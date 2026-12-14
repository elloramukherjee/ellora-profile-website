import "server-only";
import { Types, type QueryFilter as FilterQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { escapeRegex, normalizeEmail, normalizePhone } from "@/lib/crm/normalize";
import { CONTACT_STATUSES, CRM_SERVICES, LEAD_SOURCES, type LeadSource } from "@/lib/crm/constants";
import type { ContactInput } from "@/lib/crm/schemas";
import { Contact, type ContactDoc } from "@/models/crm/Contact";
import { Lead } from "@/models/crm/Lead";
import { Task } from "@/models/crm/Task";
import { Activity } from "@/models/crm/Activity";
import { CrmSetting } from "@/models/crm/CrmSetting";
import { logActivity } from "./activityService";

export async function getCrmSettings() {
  await connectToDatabase();
  const doc = await CrmSetting.findById("crm").lean();
  return {
    duplicateMatchEmail: doc?.duplicateMatchEmail ?? true,
    duplicateMatchPhone: doc?.duplicateMatchPhone ?? true,
    defaultReminderMinutes: doc?.defaultReminderMinutes ?? 24 * 60,
    websiteFollowUpDays: doc?.websiteFollowUpDays ?? 1,
  };
}

/** Finds an existing contact for these details, using the duplicate rules in Settings. */
export async function findDuplicate(
  details: { email?: string; phone?: string; whatsapp?: string },
  excludeId?: string,
): Promise<ContactDoc | null> {
  const settings = await getCrmSettings();
  const or: FilterQuery<ContactDoc>[] = [];
  const email = normalizeEmail(details.email);
  if (settings.duplicateMatchEmail && email) or.push({ email });
  if (settings.duplicateMatchPhone) {
    for (const p of new Set([normalizePhone(details.phone), normalizePhone(details.whatsapp)])) {
      if (p) or.push({ phoneNormalized: p }, { whatsappNormalized: p });
    }
  }
  if (!or.length) return null;
  const filter: FilterQuery<ContactDoc> = { $or: or };
  if (excludeId) filter._id = { $ne: new Types.ObjectId(excludeId) };
  // Prefer an email match over a phone match.
  const matches = await Contact.find(filter).sort({ createdAt: 1 }).limit(5).lean();
  return (matches.find((m) => email && m.email === email) ?? matches[0] ?? null) as ContactDoc | null;
}

function withNormalized<T extends Partial<ContactInput>>(c: T) {
  return {
    ...c,
    ...(c.email !== undefined ? { email: normalizeEmail(c.email) } : {}),
    ...(c.phone !== undefined ? { phoneNormalized: normalizePhone(c.phone) } : {}),
    ...(c.whatsapp !== undefined ? { whatsappNormalized: normalizePhone(c.whatsapp) } : {}),
  };
}

export async function createContact(input: ContactInput, opts: { allowDuplicate?: boolean; actor?: string } = {}) {
  await connectToDatabase();
  if (!opts.allowDuplicate) {
    const dup = await findDuplicate(input);
    if (dup) {
      throw new HttpError(409, `A contact with this email or phone already exists: ${dup.name}.`, {
        duplicate: { id: dup._id.toString(), name: dup.name, email: dup.email, phone: dup.phone },
      });
    }
  }
  const contact = await Contact.create(withNormalized(input));
  await logActivity({
    type: "contact.created",
    contactId: contact._id,
    source: input.source,
    description: `Added from ${input.source === "manual" ? "manual entry" : input.source}.`,
    actor: opts.actor,
  });
  return contact;
}

const MERGE_FIELDS = ["email", "phone", "whatsapp", "company", "website", "industry", "location"] as const;

/**
 * Creates the contact, or merges into the matching one (duplicate rules from Settings).
 * Merging only fills empty fields, unless `overwrite` is set; services and tags are combined.
 */
export async function upsertContact(
  input: Partial<ContactInput> & { name: string; source: LeadSource },
  opts: { overwrite?: boolean; actor?: string; activityDescription?: string } = {},
): Promise<{ contact: ContactDoc; created: boolean; changed: string[] }> {
  await connectToDatabase();
  const existing = await findDuplicate(input);
  if (!existing) {
    const contact = await Contact.create(withNormalized({ status: "prospect", ...input }));
    await logActivity({
      type: input.source === "import" ? "contact.imported" : "contact.created",
      contactId: contact._id,
      source: input.source,
      description: opts.activityDescription ?? `Added from ${input.source}.`,
      actor: opts.actor,
    });
    return { contact: contact.toObject() as ContactDoc, created: true, changed: [] };
  }

  const set: Record<string, unknown> = {};
  for (const f of MERGE_FIELDS) {
    const incoming = input[f];
    if (incoming && (opts.overwrite || !existing[f]) && incoming !== existing[f]) set[f] = incoming;
  }
  if (opts.overwrite && input.name && input.name !== existing.name) set.name = input.name;
  if (opts.overwrite && input.notes) set.notes = input.notes;
  const services = [...new Set([...(existing.services ?? []), ...(input.services ?? [])])];
  const tags = [...new Set([...(existing.tags ?? []), ...(input.tags ?? [])])];
  if (services.length !== (existing.services ?? []).length) set.services = services;
  if (tags.length !== (existing.tags ?? []).length) set.tags = tags;

  const changed = Object.keys(set);
  if (changed.length) {
    await Contact.updateOne({ _id: existing._id }, { $set: withNormalized(set as Partial<ContactInput>) });
    await syncLeadCopies(existing._id.toString());
  }
  const contact = (await Contact.findById(existing._id).lean()) as ContactDoc;
  return { contact, created: false, changed };
}

export async function updateContact(id: string, input: ContactInput, actor?: string) {
  await connectToDatabase();
  const before = await Contact.findById(id).lean();
  if (!before) throw new HttpError(404, "Contact not found.");
  const dup = await findDuplicate(input, id);
  if (dup) {
    throw new HttpError(409, `Another contact already uses this email or phone: ${dup.name}.`, {
      duplicate: { id: dup._id.toString(), name: dup.name },
    });
  }
  await Contact.updateOne({ _id: id }, { $set: withNormalized(input) }, { runValidators: true });
  const changed = (Object.keys(input) as (keyof ContactInput)[]).filter(
    (k) => JSON.stringify(input[k]) !== JSON.stringify((before as Record<string, unknown>)[k] ?? ""),
  );
  if (changed.length) {
    await logActivity({ type: "contact.updated", contactId: id, description: `Updated: ${changed.join(", ")}.`, actor });
    await syncLeadCopies(id);
  }
  return Contact.findById(id).lean();
}

/** Keeps the name/company/email/phone copies on the contact's leads in step. */
async function syncLeadCopies(contactId: string) {
  const c = await Contact.findById(contactId).lean();
  if (!c) return;
  await Lead.updateMany(
    { contactId: c._id },
    { $set: { name: c.name, company: c.company, email: c.email, phone: c.phone || c.whatsapp } },
  );
}

/** Deletes the contact and everything attached to it (leads, follow-ups, timeline). */
export async function deleteContact(id: string) {
  await connectToDatabase();
  const _id = new Types.ObjectId(id);
  const c = await Contact.findById(_id).lean();
  if (!c) throw new HttpError(404, "Contact not found.");
  const leadIds = (await Lead.find({ contactId: _id }).select("_id").lean()).map((l) => l._id);
  const [leads, tasks, activities] = await Promise.all([
    Lead.deleteMany({ contactId: _id }),
    Task.deleteMany({ $or: [{ contactId: _id }, { leadId: { $in: leadIds } }] }),
    Activity.deleteMany({ $or: [{ contactId: _id }, { leadId: { $in: leadIds } }] }),
  ]);
  await Contact.deleteOne({ _id });
  // Phase hooks: conversations/messages are unlinked (kept as inbox history) when those modules exist.
  const mongoose = (await import("mongoose")).default;
  for (const name of ["conversations", "messages"]) {
    if (mongoose.connection.db) {
      await mongoose.connection.db.collection(name).updateMany({ contactId: _id }, { $set: { contactId: null } });
    }
  }
  return { name: c.name, leads: leads.deletedCount, tasks: tasks.deletedCount, activities: activities.deletedCount };
}

export interface ContactFilters {
  q?: string;
  source?: string;
  status?: string;
  service?: string;
  tag?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: number;
}

export function contactQuery(f: ContactFilters): FilterQuery<ContactDoc> {
  const filter: Record<string, any> = {};
  if (f.q?.trim()) {
    const q = f.q.trim().slice(0, 100);
    const rx = new RegExp(escapeRegex(q), "i");
    const or: FilterQuery<ContactDoc>[] = [{ name: rx }, { email: rx }, { company: rx }, { phone: rx }, { whatsapp: rx }, { tags: rx }];
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 4) {
      or.push({ phoneNormalized: new RegExp(escapeRegex(digits)) }, { whatsappNormalized: new RegExp(escapeRegex(digits)) });
    }
    filter.$or = or;
  }
  if (f.source && (LEAD_SOURCES as readonly string[]).includes(f.source)) filter.source = f.source;
  if (f.status && (CONTACT_STATUSES as readonly string[]).includes(f.status)) filter.status = f.status;
  if (f.service && (CRM_SERVICES as readonly string[]).includes(f.service)) filter.services = f.service;
  if (f.tag) filter.tags = f.tag.slice(0, 40);
  const created: Record<string, Date> = {};
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) created.$gte = new Date(`${f.from}T00:00:00+05:30`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) created.$lte = new Date(`${f.to}T23:59:59.999+05:30`);
  if (Object.keys(created).length) filter.createdAt = created;
  return filter as FilterQuery<ContactDoc>;
}

const SORTS: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name: { name: 1 },
  recent: { lastActivityAt: -1 },
};

export const PAGE_SIZE = 25;

export async function listContacts(f: ContactFilters) {
  await connectToDatabase();
  const filter = contactQuery(f);
  const page = Math.max(1, Math.min(1000, f.page ?? 1));
  const [items, total] = await Promise.all([
    Contact.find(filter)
      .sort(SORTS[f.sort ?? ""] ?? SORTS.newest)
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Contact.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function allTags(): Promise<string[]> {
  await connectToDatabase();
  return (await Contact.distinct("tags")).filter(Boolean).sort();
}
