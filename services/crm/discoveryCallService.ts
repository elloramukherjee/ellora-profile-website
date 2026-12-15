import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { Booking } from "@/models/Booking";
import { Contact } from "@/models/crm/Contact";
import { Lead } from "@/models/crm/Lead";
import { logActivity } from "./activityService";
import { backfillBookings, bookingsNotInCrm } from "./websiteIntake";

/**
 * Discovery calls = the website's booking requests, read straight from the MongoDB `bookings`
 * collection. Every booking is also linked to a CRM contact and lead (see websiteIntake.ts).
 */
export const DISCOVERY_PAGE_SIZE = 20;
const BOOKING_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

let lastSync = 0;
/**
 * Adds any booking that is not in the CRM yet (made before the CRM existed, or whose CRM step
 * failed). Cheap when there is nothing to do; runs at most once a minute per server.
 */
export async function syncBookingsToCrm(force = false) {
  if (!force && Date.now() - lastSync < 60_000) return { done: 0, failed: 0 };
  lastSync = Date.now();
  try {
    if ((await bookingsNotInCrm()) === 0) return { done: 0, failed: 0 };
    return await backfillBookings();
  } catch (err) {
    console.error("[crm] booking sync failed:", err instanceof Error ? err.message : err);
    return { done: 0, failed: 0 };
  }
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listDiscoveryCalls(f: { q?: string; status?: string; service?: string; when?: string; page?: number }) {
  await connectToDatabase();
  const filter: Record<string, unknown> = {};
  if (f.status && (BOOKING_STATUSES as readonly string[]).includes(f.status)) filter.status = f.status;
  if (f.service) filter.service = f.service;
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10); // India date
  if (f.when === "upcoming") filter.preferredDate = { $gte: today };
  if (f.when === "past") filter.preferredDate = { $lt: today };
  if (f.q?.trim()) {
    const rx = new RegExp(esc(f.q.trim().slice(0, 100)), "i");
    filter.$or = [{ name: rx }, { email: rx }, { company: rx }, { phone: rx }, { projectDescription: rx }];
  }
  const page = Math.max(1, f.page ?? 1);
  const sort: Record<string, 1 | -1> = f.when === "upcoming" ? { preferredDate: 1, preferredTime: 1 } : { createdAt: -1 };
  const [items, total, counts] = await Promise.all([
    Booking.find(filter).sort(sort).skip((page - 1) * DISCOVERY_PAGE_SIZE).limit(DISCOVERY_PAGE_SIZE).lean(),
    Booking.countDocuments(filter),
    Booking.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);

  // Which linked CRM records still exist (they can be deleted separately).
  const leadIds = items.map((b) => b.crmLeadId).filter(Boolean) as Types.ObjectId[];
  const contactIds = items.map((b) => b.crmContactId).filter(Boolean) as Types.ObjectId[];
  const [leads, contacts] = await Promise.all([
    Lead.find({ _id: { $in: leadIds } }).select("number status").lean(),
    Contact.find({ _id: { $in: contactIds } }).select("_id").lean(),
  ]);
  const leadMap = new Map(leads.map((l) => [String(l._id), l]));
  const contactSet = new Set(contacts.map((c) => String(c._id)));

  return {
    items: items.map((b) => ({
      ...b,
      lead: b.crmLeadId ? leadMap.get(String(b.crmLeadId)) ?? null : null,
      contactExists: b.crmContactId ? contactSet.has(String(b.crmContactId)) : false,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / DISCOVERY_PAGE_SIZE)),
    counts: Object.fromEntries(BOOKING_STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n ?? 0])) as Record<BookingStatus, number>,
  };
}

/** The discovery call behind a lead, if the lead came from the website form. */
export async function discoveryCallForLead(leadId: string) {
  await connectToDatabase();
  return Booking.findOne({ crmLeadId: new Types.ObjectId(leadId) }).lean();
}

export async function updateDiscoveryCall(id: string, status: BookingStatus, actor: string) {
  await connectToDatabase();
  const before = await Booking.findById(id).lean();
  if (!before) throw new HttpError(404, "This discovery call no longer exists.");
  if (before.status === status) return before;
  const after = await Booking.findByIdAndUpdate(id, { $set: { status } }, { new: true }).lean();
  if (before.crmContactId && (await Contact.exists({ _id: before.crmContactId }))) {
    await logActivity({
      type: "booking.status_changed",
      contactId: before.crmContactId,
      leadId: before.crmLeadId && (await Lead.exists({ _id: before.crmLeadId })) ? before.crmLeadId : null,
      source: "website",
      description: `Discovery call for ${before.preferredDate} at ${before.preferredTime}: ${before.status} → ${status}.`,
      ref: { kind: "booking", id },
      meta: { from: before.status, to: status },
      actor,
    });
  }
  return after;
}

/** Deletes the booking record only. The CRM contact, lead and timeline stay. */
export async function deleteDiscoveryCall(id: string, actor: string) {
  await connectToDatabase();
  const b = await Booking.findById(id).lean();
  if (!b) throw new HttpError(404, "This discovery call no longer exists.");
  await Booking.deleteOne({ _id: b._id });
  if (b.crmContactId && (await Contact.exists({ _id: b.crmContactId }))) {
    await logActivity({
      type: "booking.deleted",
      contactId: b.crmContactId,
      leadId: b.crmLeadId && (await Lead.exists({ _id: b.crmLeadId })) ? b.crmLeadId : null,
      source: "website",
      description: `Discovery call request for ${b.preferredDate} at ${b.preferredTime} was deleted.`,
      ref: { kind: "booking", id },
      actor,
    });
  }
  return b;
}
