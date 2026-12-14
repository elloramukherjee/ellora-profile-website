import "server-only";
import { connectToDatabase } from "@/lib/mongodb";
import { CRM_SERVICES, type CrmService } from "@/lib/crm/constants";
import { Booking } from "@/models/Booking";
import { Lead } from "@/models/crm/Lead";
import { Task } from "@/models/crm/Task";
import { Activity } from "@/models/crm/Activity";
import { logActivity } from "./activityService";
import { getCrmSettings, upsertContact } from "./contactService";
import { createLeadForContact } from "./leadService";
import { createTask } from "./taskService";

export interface BookingForCrm {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  service: string;
  preferredDate: string;
  preferredTime: string;
  timezone?: string;
  budget?: string;
  projectDescription: string;
  createdAt?: Date;
}

/** Adds working days (Mon–Fri) to a date. */
function addBusinessDays(from: Date, days: number) {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d;
}

/**
 * Website enquiry → CRM: creates or updates the contact, creates a lead (once per booking),
 * logs the booking on the timeline and adds a "reply" follow-up. Safe to run twice for the
 * same booking: every step is keyed on the booking id.
 */
export async function recordBookingInCrm(b: BookingForCrm) {
  await connectToDatabase();
  const ref = { kind: "booking", id: b.id };
  const service: CrmService = (CRM_SERVICES as readonly string[]).includes(b.service) ? (b.service as CrmService) : "other";
  const at = b.createdAt ?? new Date();

  const { contact } = await upsertContact(
    { name: b.name, email: b.email, phone: b.phone ?? "", company: b.company ?? "", source: "website", services: [service] },
    { activityDescription: "Submitted the discovery call form on the website." },
  );

  let lead = await Lead.findOne({ "sourceRef.kind": "booking", "sourceRef.id": b.id });
  if (!lead) {
    lead = await createLeadForContact(contact, {
      source: "website",
      service,
      budget: b.budget ?? "",
      notes: b.projectDescription,
      sourceRef: ref,
    });
  }

  if (!(await Activity.exists({ type: "booking.submitted", "ref.id": b.id }))) {
    await logActivity({
      type: "booking.submitted",
      contactId: contact._id,
      leadId: lead._id,
      source: "website",
      description: `Discovery call requested for ${b.preferredDate} at ${b.preferredTime}${b.timezone ? ` (${b.timezone})` : ""}.`,
      ref,
      meta: { preferredDate: b.preferredDate, preferredTime: b.preferredTime, timezone: b.timezone ?? "" },
      at,
    });
  }

  if (!(await Task.exists({ "sourceRef.kind": "booking", "sourceRef.id": b.id }))) {
    const settings = await getCrmSettings();
    const due = addBusinessDays(at, settings.websiteFollowUpDays);
    due.setUTCHours(4, 30, 0, 0); // 10:00 in India
    await createTask(
      {
        title: `Reply to discovery call request from ${b.name}`,
        description: `Requested: ${b.preferredDate} at ${b.preferredTime}${b.timezone ? ` (${b.timezone})` : ""}.`,
        leadId: lead._id,
        contactId: contact._id,
        dueAt: due,
        priority: "high",
        reminderMinutes: settings.defaultReminderMinutes,
        sourceRef: ref,
      },
      undefined,
      "website",
    );
  }

  await Booking.updateOne({ _id: b.id }, { $set: { crmContactId: contact._id, crmLeadId: lead._id } });
  return { contactId: contact._id.toString(), leadId: lead._id.toString() };
}

/** Bookings saved before the CRM existed (or whose CRM step failed) that are not in the CRM yet. */
export async function bookingsNotInCrm() {
  await connectToDatabase();
  return Booking.countDocuments({ $or: [{ crmLeadId: null }, { crmLeadId: { $exists: false } }] });
}

export async function backfillBookings(limit = 500) {
  await connectToDatabase();
  const pending = await Booking.find({ $or: [{ crmLeadId: null }, { crmLeadId: { $exists: false } }] })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
  let done = 0;
  const failed: string[] = [];
  for (const b of pending) {
    try {
      await recordBookingInCrm({ ...b, id: b._id.toString(), createdAt: (b as { createdAt?: Date }).createdAt });
      done++;
    } catch (err) {
      console.error("[crm] booking backfill failed:", err instanceof Error ? err.message : err);
      failed.push(b._id.toString());
    }
  }
  return { done, failed: failed.length };
}
