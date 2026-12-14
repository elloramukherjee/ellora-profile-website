import "server-only";
import { connectToDatabase } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { sendBookingEmails } from "@/services/emailService";
import { recordBookingInCrm } from "@/services/crm/websiteIntake";
import type { BookingRequest } from "@/lib/validation";

export type CreateBookingResult =
  | { ok: true; id: string; duplicate: boolean; emailSent: boolean }
  | { ok: false; reason: "database" };

function isDuplicateKeyError(err: unknown) {
  return typeof err === "object" && err !== null && (err as { code?: number }).code === 11000;
}

/**
 * Booking workflow: save to MongoDB → notify admin → acknowledge visitor.
 * Emails are best-effort: a delivery failure does not lose the booking,
 * which stays in the database with its emailStatus recorded.
 */
export async function createBooking(input: BookingRequest): Promise<CreateBookingResult> {
  const data = {
    name: input.name,
    email: input.email,
    company: input.company || "",
    phone: input.phone || "",
    service: input.service,
    preferredDate: input.preferredDate,
    preferredTime: input.preferredTime,
    timezone: input.timezone || "",
    budget: input.budget || "",
    projectDescription: input.projectDescription,
    submissionId: input.submissionId,
  };

  let id: string;
  try {
    await connectToDatabase();
    const doc = await Booking.create(data);
    id = doc._id.toString();
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const existing = await Booking.findOne({ submissionId: input.submissionId }).select("_id").lean();
      return { ok: true, id: existing?._id.toString() ?? "", duplicate: true, emailSent: false };
    }
    console.error("[booking] database error:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "database" };
  }

  const emailStatus = await sendBookingEmails({ ...data, id });
  try {
    await Booking.updateOne({ _id: id }, { $set: { emailStatus } });
  } catch (err) {
    console.error("[booking] could not record email status:", err instanceof Error ? err.message : err);
  }

  // Add the enquiry to the CRM. Best-effort: a failure here never affects the visitor,
  // and the booking can be added later from CRM → Settings → "Add website bookings".
  try {
    await recordBookingInCrm({ ...data, id });
  } catch (err) {
    console.error("[booking] could not add booking to the CRM:", err instanceof Error ? err.message : err);
  }

  return { ok: true, id, duplicate: false, emailSent: emailStatus.visitor === "sent" };
}
