import "server-only";
import { Types } from "mongoose";
import { Activity } from "@/models/crm/Activity";
import { Contact } from "@/models/crm/Contact";
import type { ActivityType, LeadSource } from "@/lib/crm/constants";

export interface ActivityInput {
  type: ActivityType;
  contactId?: Types.ObjectId | string | null;
  leadId?: Types.ObjectId | string | null;
  source?: LeadSource | "system";
  description?: string;
  ref?: { kind: string; id: string };
  meta?: Record<string, unknown>;
  actor?: string;
  at?: Date;
}

const oid = (v: Types.ObjectId | string | null | undefined) => (v ? new Types.ObjectId(String(v)) : null);

/** Adds a timeline entry and bumps the contact's "last activity" time. */
export async function logActivity(a: ActivityInput) {
  const doc = await Activity.create({
    type: a.type,
    contactId: oid(a.contactId),
    leadId: oid(a.leadId),
    source: a.source ?? "manual",
    description: (a.description ?? "").slice(0, 2000),
    ref: a.ref,
    meta: a.meta,
    actor: a.actor ?? "",
    ...(a.at ? { createdAt: a.at } : {}),
  });
  if (a.contactId) {
    await Contact.updateOne({ _id: oid(a.contactId) }, { $max: { lastActivityAt: a.at ?? new Date() } });
  }
  return doc;
}
