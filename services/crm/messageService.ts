import "server-only";
import { Types, type QueryFilter as FilterQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { classifyMessage, geminiConfigured, geminiModel, GeminiRateLimited } from "@/lib/crm/gemini";
import { latestPart } from "@/lib/crm/gmail/parse";
import { Message, type MessageDoc } from "@/models/crm/Message";
import { Contact } from "@/models/crm/Contact";
import type { ContactInput } from "@/lib/crm/schemas";
import { logActivity } from "./activityService";
import { upsertContact } from "./contactService";
import { createLeadForContact, type LeadRecordInput } from "./leadService";

/**
 * Review actions shared by the Gmail and WhatsApp inboxes: AI sorting, adding a sender to the
 * CRM, linking to a contact, ignoring. Nothing here sends anything.
 */
export type Channel = "gmail" | "whatsapp";
const CHANNEL_NAME: Record<Channel, string> = { gmail: "email", whatsapp: "WhatsApp message" };

/** Messages Gemini should sort: Gmail sorts every real incoming email; WhatsApp only unknown senders. */
function unsortedQuery(channel: Channel): FilterQuery<MessageDoc> {
  return channel === "gmail"
    ? { channel, direction: "in", automated: false, "ai.analyzedAt": null, review: { $in: ["pending", "linked"] } }
    : { channel, direction: "in", "ai.analyzedAt": null, review: "pending" };
}

export async function countUnsorted(channel: Channel) {
  return geminiConfigured() ? Message.countDocuments(unsortedQuery(channel)) : 0;
}

/** Sorts up to `limit` messages. Stops early (with a note) on Gemini's rate limit or a setup problem. */
export async function classifyPending(channel: Channel, limit: number): Promise<{ classified: number; note: string }> {
  if (!geminiConfigured() || limit <= 0) return { classified: 0, note: "" };
  await connectToDatabase();
  const todo = (await Message.find(unsortedQuery(channel)).sort({ receivedAt: -1 }).limit(limit).lean()) as MessageDoc[];
  let classified = 0;
  for (const msg of todo) {
    try {
      await analyseMessage(msg);
      classified++;
    } catch (err) {
      if (err instanceof GeminiRateLimited) return { classified, note: err.message };
      const reason = err instanceof Error ? err.message : "AI sorting failed.";
      // Record the failure so one bad message does not block the rest; "Sort again" retries it.
      await Message.updateOne({ _id: msg._id }, { $set: { "ai.analyzedAt": new Date(), "ai.error": reason.slice(0, 300), "ai.model": geminiModel() } });
      if (/API key|refused|not found/.test(reason)) return { classified, note: reason };
    }
  }
  return { classified, note: "" };
}

async function analyseMessage(msg: MessageDoc) {
  let body = latestPart(msg.body || msg.snippet) || msg.snippet;
  if (msg.channel === "whatsapp") {
    // A chat message is short; the sender's previous few messages give the AI the context.
    const earlier = await Message.find({ channel: "whatsapp", peer: msg.peer, direction: "in", receivedAt: { $lt: msg.receivedAt } })
      .sort({ receivedAt: -1 })
      .limit(5)
      .lean();
    body = [...earlier.reverse().map((m) => m.body), msg.body].filter(Boolean).join("\n");
  }
  const r = await classifyMessage({
    channel: msg.channel as Channel,
    fromName: msg.fromName,
    fromAddress: msg.fromAddress,
    subject: msg.subject,
    body,
    receivedAt: msg.receivedAt,
  });
  await Message.updateOne({ _id: msg._id }, { $set: { ai: { ...r, model: geminiModel(), analyzedAt: new Date(), error: "" } } });
}

export async function messagesForContact(contactId: string, channel: Channel, limit = 100) {
  await connectToDatabase();
  return Message.find({ channel, contactId: new Types.ObjectId(contactId), })
    .sort({ receivedAt: -1 })
    .limit(limit)
    .lean();
}

export async function loadMessage(id: string, channel: Channel) {
  await connectToDatabase();
  const msg = (await Message.findOne({ _id: new Types.ObjectId(id), channel }).lean()) as MessageDoc | null;
  if (!msg) throw new HttpError(404, `${channel === "gmail" ? "Email" : "Message"} not found.`);
  return msg;
}

/** Links every other unlinked message from the same sender to this contact. */
async function linkSender(msg: MessageDoc, contactId: Types.ObjectId) {
  if (msg.direction !== "in") return 0;
  const key = msg.channel === "whatsapp" ? { peer: msg.peer } : { fromAddress: msg.fromAddress };
  if (!Object.values(key)[0]) return 0;
  const r = await Message.updateMany(
    { channel: msg.channel, ...key, contactId: null, review: "pending", _id: { $ne: msg._id } },
    { $set: { contactId, review: "linked" } },
  );
  // Replies you sent to this number before it was linked belong to the contact too.
  if (msg.channel === "whatsapp") await Message.updateMany({ channel: "whatsapp", peer: msg.peer, contactId: null }, { $set: { contactId } });
  return r.modifiedCount;
}

const importedType = (channel: Channel) => (channel === "gmail" ? "gmail.imported" : "whatsapp.imported");
const describe = (msg: MessageDoc) => (msg.channel === "gmail" ? msg.subject : `“${(msg.body || msg.snippet).slice(0, 120)}”`);

export async function convertMessage(
  id: string,
  channel: Channel,
  input: { contact: ContactInput; lead: Omit<LeadRecordInput, "source" | "sourceRef"> | null },
  actor: string,
) {
  const msg = await loadMessage(id, channel);
  if (msg.review === "imported") throw new HttpError(409, `This ${CHANNEL_NAME[channel]} has already been added to the CRM.`);
  if (msg.direction !== "in") throw new HttpError(422, `Only received messages can be added as a contact.`);

  const { contact, created } = await upsertContact(
    { ...input.contact, source: channel },
    { actor, activityDescription: channel === "gmail" ? `Added from the email “${msg.subject}”.` : "Added from a WhatsApp message." },
  );
  let leadId: Types.ObjectId | null = null;
  if (input.lead) {
    const lead = await createLeadForContact(contact, { ...input.lead, source: channel, sourceRef: { kind: channel, id: msg.externalId } }, actor);
    leadId = lead._id;
  }
  await Message.updateOne({ _id: msg._id }, { $set: { review: "imported", contactId: contact._id, leadId, reviewedAt: new Date(), reviewedBy: actor } });
  const alsoLinked = await linkSender(msg, contact._id);
  await logActivity({
    type: importedType(channel),
    contactId: contact._id,
    leadId,
    source: channel,
    description: describe(msg),
    ref: { kind: "message", id: msg._id.toString() },
    actor,
    at: msg.receivedAt,
  });
  return { contactId: contact._id.toString(), leadId: leadId?.toString() ?? null, createdContact: created, alsoLinked };
}

export async function linkMessage(id: string, channel: Channel, contactId: string, actor: string) {
  const msg = await loadMessage(id, channel);
  const contact = await Contact.findById(contactId).lean();
  if (!contact) throw new HttpError(404, "Contact not found.");
  await Message.updateOne({ _id: msg._id }, { $set: { contactId: contact._id, review: "linked", reviewedAt: new Date(), reviewedBy: actor } });
  const alsoLinked = await linkSender(msg, contact._id);
  await logActivity({
    type: importedType(channel),
    contactId: contact._id,
    source: channel,
    description: describe(msg),
    ref: { kind: "message", id: msg._id.toString() },
    actor,
    at: msg.receivedAt,
  });
  return { contactId: contact._id.toString(), alsoLinked };
}

export async function setMessageReview(id: string, channel: Channel, action: "ignore" | "restore", actor: string) {
  const msg = await loadMessage(id, channel);
  // On WhatsApp a decision applies to the whole conversation with that number.
  const scope: FilterQuery<MessageDoc> = channel === "whatsapp" && msg.peer ? { channel, peer: msg.peer, direction: "in" } : { _id: msg._id };
  if (action === "ignore") {
    if (msg.review === "imported") throw new HttpError(409, "This is already in the CRM.");
    await Message.updateMany({ ...scope, review: "pending" }, { $set: { review: "ignored", reviewedAt: new Date(), reviewedBy: actor } });
    if (channel === "gmail") await Message.updateOne({ _id: msg._id, review: { $ne: "imported" } }, { $set: { review: "ignored", reviewedAt: new Date(), reviewedBy: actor } });
  } else {
    const reset = { reviewedAt: null, reviewedBy: "" };
    await Message.updateMany({ ...scope, review: "ignored", contactId: null }, { $set: { review: "pending", ...reset } });
    await Message.updateMany({ ...scope, review: "ignored", contactId: { $ne: null } }, { $set: { review: "linked", ...reset } });
  }
}

export async function reclassifyMessage(id: string, channel: Channel) {
  if (!geminiConfigured()) throw new HttpError(409, "AI sorting is not set up (GEMINI_API_KEY).");
  const msg = await loadMessage(id, channel);
  if (msg.direction !== "in") throw new HttpError(422, "Only received messages are sorted.");
  try {
    await analyseMessage(msg);
  } catch (err) {
    if (err instanceof GeminiRateLimited) throw new HttpError(429, "Gemini's rate limit was reached. Please try again in a minute.");
    throw new HttpError(502, err instanceof Error ? err.message : "AI sorting failed.");
  }
}
