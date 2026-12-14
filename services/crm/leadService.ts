import "server-only";
import { Types, type QueryFilter as FilterQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { escapeRegex } from "@/lib/crm/normalize";
import {
  CRM_SERVICES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  PRIORITIES,
  SERVICE_LABELS,
  type CrmService,
  type LeadSource,
  type LeadStatus,
  type Priority,
} from "@/lib/crm/constants";
import type { LeadCreate } from "@/lib/crm/schemas";
import { Contact, type ContactDoc } from "@/models/crm/Contact";
import { Lead, type LeadDoc } from "@/models/crm/Lead";
import { Task } from "@/models/crm/Task";
import { Activity } from "@/models/crm/Activity";
import { nextSequence } from "@/models/crm/Counter";
import { logActivity } from "./activityService";
import { upsertContact } from "./contactService";
import { createTask, refreshLeadFollowUp } from "./taskService";

export const leadCode = (n: number) => `L-${String(n).padStart(4, "0")}`;

export interface LeadRecordInput {
  title?: string;
  service?: CrmService;
  source: LeadSource;
  budget?: string;
  value?: number;
  priority?: Priority;
  status?: LeadStatus;
  notes?: string;
  nextFollowUp?: Date | null;
  sourceRef?: { kind: string; id: string };
}

/** Creates a lead for an existing contact (used by every intake channel). */
export async function createLeadForContact(contact: ContactDoc, input: LeadRecordInput, actor?: string) {
  await connectToDatabase();
  const service = input.service ?? "other";
  const lead = await Lead.create({
    number: await nextSequence("lead"),
    contactId: contact._id,
    title: input.title?.trim() || `${SERVICE_LABELS[service]} · ${contact.company || contact.name}`,
    name: contact.name,
    company: contact.company,
    email: contact.email,
    phone: contact.phone || contact.whatsapp,
    service,
    source: input.source,
    budget: input.budget ?? "",
    value: input.value ?? 0,
    priority: input.priority ?? "medium",
    status: input.status ?? "new",
    assignedTo: (process.env.CRM_ADMIN_EMAIL ?? "").toLowerCase(),
    notes: input.notes ?? "",
    sourceRef: input.sourceRef,
    ...(input.status === "won" ? { wonAt: new Date() } : {}),
    ...(input.status === "lost" ? { lostAt: new Date() } : {}),
  });

  const contactPatch: Record<string, unknown> = {};
  if (contact.status === "prospect" || contact.status === "inactive") contactPatch.status = input.status === "won" ? "customer" : "active";
  if (service !== "other" && !(contact.services ?? []).includes(service)) contactPatch.services = [...(contact.services ?? []), service];
  if (Object.keys(contactPatch).length) await Contact.updateOne({ _id: contact._id }, { $set: contactPatch });

  await logActivity({
    type: "lead.created",
    contactId: contact._id,
    leadId: lead._id,
    source: input.source,
    description: `${leadCode(lead.number)} · ${lead.title}`,
    ref: { kind: "lead", id: lead._id.toString() },
    actor,
  });

  if (input.nextFollowUp) {
    await createTask(
      { title: `Follow up: ${lead.title}`, leadId: lead._id, contactId: contact._id, dueAt: input.nextFollowUp, priority: lead.priority },
      actor,
    );
  }
  return lead;
}

export async function createLead(input: LeadCreate, actor?: string) {
  await connectToDatabase();
  let contact: ContactDoc | null = null;
  if (input.contactId) {
    contact = await Contact.findById(input.contactId).lean();
    if (!contact) throw new HttpError(404, "Contact not found.");
  } else if (input.newContact) {
    contact = (await upsertContact({ ...input.newContact, source: input.source }, { actor })).contact;
  }
  return createLeadForContact(contact!, input, actor);
}

export async function changeLeadStatus(id: string, status: LeadStatus, opts: { lostReason?: string; actor?: string } = {}) {
  await connectToDatabase();
  const lead = await Lead.findById(id);
  if (!lead) throw new HttpError(404, "Lead not found.");
  const from = lead.status as LeadStatus;
  if (from === status) return lead.toObject();

  lead.status = status;
  lead.statusChangedAt = new Date();
  if (status === "won") lead.wonAt = new Date();
  if (status === "lost") {
    lead.lostAt = new Date();
    lead.lostReason = opts.lostReason ?? "";
  }
  if (from === "won" && status !== "won") lead.wonAt = null;
  if (from === "lost" && status !== "lost") lead.lostAt = null;
  await lead.save();

  await logActivity({
    type: "lead.status_changed",
    contactId: lead.contactId,
    leadId: lead._id,
    description: `${leadCode(lead.number)}: ${LEAD_STATUS_LABELS[from]} → ${LEAD_STATUS_LABELS[status]}${
      status === "lost" && opts.lostReason ? ` (${opts.lostReason})` : ""
    }`,
    meta: { from, to: status },
    actor: opts.actor,
  });

  if (status === "won") {
    await Contact.updateOne({ _id: lead.contactId }, { $set: { status: "customer" } });
    await logActivity({
      type: "lead.converted",
      contactId: lead.contactId,
      leadId: lead._id,
      description: `${leadCode(lead.number)} won: contact is now a customer.`,
      actor: opts.actor,
    });
  }
  return lead.toObject();
}

export async function updateLead(id: string, patch: Partial<LeadRecordInput> & { lostReason?: string }, actor?: string) {
  await connectToDatabase();
  const lead = await Lead.findById(id).lean();
  if (!lead) throw new HttpError(404, "Lead not found.");

  const { status, nextFollowUp, lostReason, ...fields } = patch;
  const set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && JSON.stringify(v) !== JSON.stringify((lead as Record<string, unknown>)[k])) set[k] = v;
  }
  if (Object.keys(set).length) {
    await Lead.updateOne({ _id: id }, { $set: set }, { runValidators: true });
    await logActivity({
      type: "lead.updated",
      contactId: lead.contactId,
      leadId: lead._id,
      description: `${leadCode(lead.number)} updated: ${Object.keys(set).join(", ")}.`,
      actor,
    });
  }
  if (status && status !== lead.status) await changeLeadStatus(id, status, { lostReason, actor });

  // A lead's "next follow-up" is always its earliest open follow-up task. Setting a date
  // moves that task (or creates one); open follow-ups are completed or deleted on the Follow-ups page.
  if (nextFollowUp) {
    const current = lead.nextFollowUp?.getTime() ?? null;
    if (current !== nextFollowUp.getTime()) {
      const open = await Task.findOne({ leadId: lead._id, status: "open" }).sort({ dueAt: 1 });
      if (open) {
        const { updateTask } = await import("./taskService");
        await updateTask(open._id.toString(), { dueAt: nextFollowUp }, actor);
      } else {
        await createTask(
          { title: `Follow up: ${set.title ?? lead.title}`, leadId: lead._id, dueAt: nextFollowUp, priority: lead.priority as Priority },
          actor,
        );
      }
    }
  } else {
    await refreshLeadFollowUp(lead._id);
  }
  return Lead.findById(id).lean();
}

export async function deleteLead(id: string) {
  await connectToDatabase();
  const lead = await Lead.findByIdAndDelete(id).lean();
  if (!lead) throw new HttpError(404, "Lead not found.");
  await Promise.all([Task.deleteMany({ leadId: lead._id }), Activity.deleteMany({ leadId: lead._id, contactId: null })]);
  // Keep the contact's timeline entries about this lead, but unlink them.
  await Activity.updateMany({ leadId: lead._id }, { $set: { leadId: null } });
  return lead;
}

export interface LeadFilters {
  q?: string;
  status?: string;
  priority?: string;
  source?: string;
  service?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: number;
}

export function leadQuery(f: LeadFilters): FilterQuery<LeadDoc> {
  const filter: Record<string, any> = {};
  if (f.q?.trim()) {
    const q = f.q.trim().slice(0, 100);
    const rx = new RegExp(escapeRegex(q), "i");
    const or: FilterQuery<LeadDoc>[] = [{ title: rx }, { name: rx }, { company: rx }, { email: rx }, { phone: rx }];
    const m = q.match(/^L-?0*(\d+)$/i);
    if (m) or.push({ number: Number(m[1]) });
    filter.$or = or;
  }
  if (f.status === "open") filter.status = { $nin: ["won", "lost"] };
  else if (f.status && (LEAD_STATUSES as readonly string[]).includes(f.status)) filter.status = f.status;
  if (f.priority && (PRIORITIES as readonly string[]).includes(f.priority)) filter.priority = f.priority;
  if (f.source && (LEAD_SOURCES as readonly string[]).includes(f.source)) filter.source = f.source;
  if (f.service && (CRM_SERVICES as readonly string[]).includes(f.service)) filter.service = f.service;
  const created: Record<string, Date> = {};
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) created.$gte = new Date(`${f.from}T00:00:00+05:30`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) created.$lte = new Date(`${f.to}T23:59:59.999+05:30`);
  if (Object.keys(created).length) filter.createdAt = created;
  return filter as FilterQuery<LeadDoc>;
}

const SORTS: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  value: { value: -1, createdAt: -1 },
  followup: { nextFollowUp: 1, createdAt: -1 },
  updated: { updatedAt: -1 },
};
export const LEAD_PAGE_SIZE = 25;

export async function listLeads(f: LeadFilters) {
  await connectToDatabase();
  const filter = leadQuery(f);
  const page = Math.max(1, Math.min(1000, f.page ?? 1));
  const [items, total] = await Promise.all([
    Lead.find(filter).sort(SORTS[f.sort ?? ""] ?? SORTS.newest).skip((page - 1) * LEAD_PAGE_SIZE).limit(LEAD_PAGE_SIZE).lean(),
    Lead.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / LEAD_PAGE_SIZE)) };
}

/** Leads for the pipeline board: all open leads, plus won/lost from the last 90 days. */
export async function boardLeads(f: Omit<LeadFilters, "status" | "page" | "sort">) {
  await connectToDatabase();
  const since = new Date(Date.now() - 90 * 24 * 3600 * 1000);
  const filter: Record<string, unknown> = {
    ...leadQuery(f),
    $and: [{ $or: [{ status: { $nin: ["won", "lost"] } }, { statusChangedAt: { $gte: since } }] }],
  };
  return Lead.find(filter as FilterQuery<LeadDoc>).sort({ statusChangedAt: -1 }).limit(1000).lean();
}

export async function getLeadDetail(id: string) {
  await connectToDatabase();
  if (!Types.ObjectId.isValid(id)) return null;
  const lead = await Lead.findById(id).lean();
  if (!lead) return null;
  const [contact, tasks, activities] = await Promise.all([
    Contact.findById(lead.contactId).lean(),
    Task.find({ leadId: lead._id }).sort({ status: -1, dueAt: 1 }).lean(),
    Activity.find({ leadId: lead._id }).sort({ createdAt: -1 }).limit(200).lean(),
  ]);
  return { lead, contact, tasks, activities };
}
