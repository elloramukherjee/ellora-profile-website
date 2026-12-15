import "server-only";
import { type PipelineStage } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { escapeRegex, normalizePhone } from "@/lib/crm/normalize";
import { geminiConfigured, GeminiRateLimited, suggestReply } from "@/lib/crm/gemini";
import { sendText, WhatsAppSendError, whatsappConfig, type WaInbound, type WaStatus } from "@/lib/crm/whatsapp";
import { Message, type MessageDoc } from "@/models/crm/Message";
import { Contact } from "@/models/crm/Contact";
import { logActivity } from "./activityService";

const WINDOW_MS = 24 * 60 * 60 * 1000; // WhatsApp's customer service window for free-form replies

/** "+919845011122" → "919845011122" (how WhatsApp writes numbers) */
export const digits = (peer: string) => peer.replace(/\D/g, "");

async function contactFor(peer: string) {
  const byPhone = await Contact.findOne({ $or: [{ whatsappNormalized: peer }, { phoneNormalized: peer }] })
    .sort({ whatsappNormalized: -1, createdAt: 1 })
    .lean();
  if (byPhone) return byPhone;
  // The conversation may have been linked by hand to a contact with a different number on file.
  const linked = await Message.findOne({ channel: "whatsapp", peer, contactId: { $ne: null } }).sort({ receivedAt: -1 }).lean();
  return linked?.contactId ? Contact.findById(linked.contactId).lean() : null;
}

/* ─── Webhook ─── */

export async function storeInbound(messages: WaInbound[]): Promise<{ stored: number }> {
  if (!messages.length) return { stored: 0 };
  await connectToDatabase();
  let stored = 0;
  for (const m of messages) {
    const peer = normalizePhone(`+${m.from}`);
    if (!peer) continue;
    const contact = await contactFor(peer);
    // A conversation you chose to ignore stays ignored when they write again.
    const muted =
      !contact &&
      (await Message.exists({ channel: "whatsapp", peer, direction: "in", review: "ignored" })) &&
      !(await Message.exists({ channel: "whatsapp", peer, direction: "in", review: "pending" }));
    const res = await Message.updateOne(
      { channel: "whatsapp", externalId: m.id },
      {
        $setOnInsert: {
          channel: "whatsapp",
          externalId: m.id,
          direction: "in",
          fromName: m.name,
          fromAddress: peer,
          peer,
          to: [],
          subject: "",
          kind: m.kind,
          snippet: m.text.slice(0, 200),
          body: m.text,
          receivedAt: m.at,
          contactId: contact?._id ?? null,
          review: contact ? "linked" : muted ? "ignored" : "pending",
        },
      },
      { upsert: true },
    );
    if (res.upsertedCount > 0) {
      stored++;
      if (contact) {
        await logActivity({
          type: "whatsapp.received",
          contactId: contact._id,
          source: "whatsapp",
          description: m.text.slice(0, 300),
          ref: { kind: "message", id: String(res.upsertedId) },
          at: m.at,
        });
      }
    }
  }
  return { stored };
}

const RANK = { "": 0, sent: 1, delivered: 2, read: 3, failed: 4 } as const;

/** Delivery reports for replies you sent. Reports can arrive out of order; status only moves forward. */
export async function applyStatuses(statuses: WaStatus[]) {
  if (!statuses.length) return;
  await connectToDatabase();
  for (const s of statuses) {
    const msg = await Message.findOne({ channel: "whatsapp", externalId: s.id, direction: "out" }, { delivery: 1 }).lean();
    if (!msg) continue;
    const current = (msg.delivery?.status ?? "") as keyof typeof RANK;
    if (RANK[s.status] <= RANK[current]) continue;
    await Message.updateOne({ _id: msg._id }, { $set: { "delivery.status": s.status, "delivery.at": s.at, "delivery.error": s.error } });
  }
}

/* ─── Inbox ─── */

export const WA_TABS = ["review", "contacts", "ignored", "all"] as const;
export type WaTab = (typeof WA_TABS)[number];

const isIn = { $eq: ["$direction", "in"] };

function conversationsPipeline(): PipelineStage[] {
  return [
    { $match: { channel: "whatsapp" } },
    { $sort: { receivedAt: -1 } },
    {
      $group: {
        _id: "$peer",
        lastAt: { $first: "$receivedAt" },
        lastBody: { $first: "$body" },
        lastDirection: { $first: "$direction" },
        name: { $max: { $cond: [isIn, "$fromName", ""] } },
        contactId: { $max: "$contactId" },
        lastIn: { $max: { $cond: [isIn, "$receivedAt", null] } },
        inbound: { $sum: { $cond: [isIn, 1, 0] } },
        pending: { $sum: { $cond: [{ $and: [isIn, { $eq: ["$review", "pending"] }] }, 1, 0] } },
        ignored: { $sum: { $cond: [{ $and: [isIn, { $eq: ["$review", "ignored"] }] }, 1, 0] } },
        likelyLead: { $max: { $cond: [{ $and: [isIn, { $eq: ["$review", "pending"] }, { $eq: ["$ai.isLead", true] }] }, 1, 0] } },
      },
    },
  ];
}

const TAB_MATCH: Record<WaTab, Record<string, unknown>> = {
  review: { pending: { $gt: 0 } },
  contacts: { contactId: { $ne: null } },
  ignored: { ignored: { $gt: 0 }, pending: 0, contactId: null },
  all: {},
};

export interface Conversation {
  peer: string;
  name: string;
  contactId: string | null;
  contactName: string;
  lastAt: Date;
  lastBody: string;
  lastDirection: "in" | "out";
  lastIn: Date | null;
  pending: number;
  likelyLead: boolean;
}

const PAGE_SIZE = 25;

export async function listConversations(f: { tab?: string; q?: string; page?: number }) {
  await connectToDatabase();
  const tab: WaTab = (WA_TABS as readonly string[]).includes(f.tab ?? "") ? (f.tab as WaTab) : "review";
  const page = Math.max(1, Math.min(200, f.page ?? 1));
  const q = f.q?.trim().slice(0, 60);
  const search: Record<string, unknown> = q
    ? { $or: [{ name: new RegExp(escapeRegex(q), "i") }, { _id: new RegExp(escapeRegex(q.replace(/[\s()-]/g, ""))) }, { lastBody: new RegExp(escapeRegex(q), "i") }] }
    : {};
  const [result] = await Message.aggregate([
    ...conversationsPipeline(),
    {
      $facet: {
        items: [{ $match: { ...TAB_MATCH[tab], ...search } }, { $sort: { lastAt: -1 } }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }],
        total: [{ $match: { ...TAB_MATCH[tab], ...search } }, { $count: "n" }],
        ...Object.fromEntries(WA_TABS.map((t) => [`count_${t}`, [{ $match: TAB_MATCH[t] }, { $count: "n" }]])),
      },
    },
  ]);
  const raw = (result?.items ?? []) as (Omit<Conversation, "peer" | "contactName" | "likelyLead" | "contactId"> & { _id: string; contactId: unknown; likelyLead: number })[];
  const ids = raw.map((c) => (c.contactId ? String(c.contactId) : "")).filter(Boolean);
  const names = new Map((await Contact.find({ _id: { $in: ids } }, { name: 1 }).lean()).map((c) => [c._id.toString(), c.name]));
  const items: Conversation[] = raw.map((c) => ({
    peer: c._id,
    name: c.name,
    contactId: c.contactId ? String(c.contactId) : null,
    contactName: c.contactId ? names.get(String(c.contactId)) ?? "" : "",
    lastAt: c.lastAt,
    lastBody: c.lastBody,
    lastDirection: c.lastDirection,
    lastIn: c.lastIn,
    pending: c.pending,
    likelyLead: c.likelyLead > 0,
  }));
  const total = result?.total?.[0]?.n ?? 0;
  return {
    tab,
    items,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts: Object.fromEntries(WA_TABS.map((t) => [t, result?.[`count_${t}`]?.[0]?.n ?? 0])) as Record<WaTab, number>,
  };
}

export async function getConversation(peerDigits: string) {
  await connectToDatabase();
  const peer = normalizePhone(`+${peerDigits.replace(/\D/g, "")}`);
  if (!peer) return null;
  const messages = (await Message.find({ channel: "whatsapp", peer }).sort({ receivedAt: -1 }).limit(200).lean()).reverse() as MessageDoc[];
  if (!messages.length) return null;
  const inbound = messages.filter((m) => m.direction === "in");
  const latestIn = inbound[inbound.length - 1] ?? null;
  // The newest message the AI has read, for its suggestions on this conversation.
  const analysed = [...inbound].reverse().find((m) => m.ai?.analyzedAt) ?? null;
  const contactId = [...messages].reverse().find((m) => m.contactId)?.contactId ?? null;
  const contact = contactId ? await Contact.findById(contactId, { name: 1, company: 1 }).lean() : null;
  const windowEndsAt = latestIn ? new Date(latestIn.receivedAt.getTime() + WINDOW_MS) : null;
  return {
    peer,
    name: [...inbound].reverse().find((m) => m.fromName)?.fromName ?? "",
    messages,
    latestIn,
    analysed,
    contact: contact ? { _id: contact._id.toString(), name: contact.name, company: contact.company ?? "" } : null,
    windowEndsAt,
    canReply: Boolean(windowEndsAt && windowEndsAt.getTime() > Date.now()),
  };
}

/* ─── Replies (always approved by the admin) ─── */

export async function sendReply(peerInput: string, text: string, actor: string) {
  await connectToDatabase();
  const peer = normalizePhone(peerInput);
  if (!peer) throw new HttpError(422, "Invalid phone number.");
  const lastIn = await Message.findOne({ channel: "whatsapp", peer, direction: "in" }).sort({ receivedAt: -1 }).lean();
  if (!lastIn) throw new HttpError(422, "You can only reply to people who have messaged you on WhatsApp.");
  if (Date.now() - lastIn.receivedAt.getTime() > WINDOW_MS) {
    throw new HttpError(422, "More than 24 hours have passed since their last message. WhatsApp only allows an approved template message now, so please reply from WhatsApp Business or call them.");
  }
  if (!whatsappConfig().send) throw new HttpError(409, "Sending is not set up (WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID).");

  let wamid: string;
  try {
    wamid = await sendText(digits(peer), text);
  } catch (err) {
    if (err instanceof WhatsAppSendError) throw new HttpError(err.status, err.message);
    throw err;
  }
  const contact = await contactFor(peer);
  const doc = await Message.create({
    channel: "whatsapp",
    externalId: wamid,
    direction: "out",
    fromName: "",
    fromAddress: "",
    peer,
    to: [peer],
    subject: "",
    kind: "text",
    snippet: text.slice(0, 200),
    body: text,
    receivedAt: new Date(),
    contactId: contact?._id ?? null,
    review: contact ? "linked" : "pending",
    delivery: { status: "sent", at: new Date(), error: "" },
    sentBy: actor,
  });
  if (contact) {
    await logActivity({
      type: "whatsapp.sent",
      contactId: contact._id,
      source: "whatsapp",
      description: text.slice(0, 300),
      ref: { kind: "message", id: doc._id.toString() },
      actor,
    });
  }
  return { id: doc._id.toString(), wamid };
}

export async function suggestWhatsAppReply(peerInput: string): Promise<string> {
  if (!geminiConfigured()) throw new HttpError(409, "AI suggestions are not set up (GEMINI_API_KEY).");
  await connectToDatabase();
  const peer = normalizePhone(peerInput);
  const messages = await Message.find({ channel: "whatsapp", peer }).sort({ receivedAt: -1 }).limit(12).lean();
  if (!messages.some((m) => m.direction === "in")) throw new HttpError(422, "There is no message to reply to.");
  const contact = await contactFor(peer!);
  try {
    return await suggestReply(
      messages.reverse().map((m) => ({ direction: m.direction as "in" | "out", body: m.body, at: m.receivedAt })),
      contact?.name ?? messages.find((m) => m.fromName)?.fromName ?? "",
    );
  } catch (err) {
    if (err instanceof GeminiRateLimited) throw new HttpError(429, "Gemini's rate limit was reached. Please try again in a minute.");
    throw new HttpError(502, err instanceof Error ? err.message : "The AI could not suggest a reply.");
  }
}
