import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { SERVICE_SLUGS } from "@/types";

const BookingSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    company: { type: String, trim: true, maxlength: 120, default: "" },
    phone: { type: String, trim: true, maxlength: 25, default: "" },
    service: { type: String, required: true, enum: SERVICE_SLUGS },
    preferredDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    preferredTime: { type: String, required: true, maxlength: 20 },
    timezone: { type: String, maxlength: 64, default: "" },
    budget: { type: String, maxlength: 40, default: "" },
    projectDescription: { type: String, required: true, trim: true, maxlength: 3000 },
    status: {
      type: String,
      enum: ["Pending", "Confirmed", "Completed", "Cancelled"],
      default: "Pending",
    },
    // Client-generated id: a unique index makes double submissions harmless.
    submissionId: { type: String, required: true, unique: true },
    emailStatus: {
      admin: { type: String, enum: ["pending", "sent", "failed", "skipped"], default: "pending" },
      visitor: { type: String, enum: ["pending", "sent", "failed", "skipped"], default: "pending" },
    },
    // Set once the booking has been added to the CRM (contact + lead).
    crmContactId: { type: Schema.Types.ObjectId, default: null },
    crmLeadId: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true, collection: "bookings" },
);

BookingSchema.index({ createdAt: -1 });
BookingSchema.index({ status: 1, createdAt: -1 });
BookingSchema.index({ email: 1, createdAt: -1 });

export type BookingDoc = InferSchemaType<typeof BookingSchema>;

export const Booking: Model<BookingDoc> =
  (mongoose.models.Booking as Model<BookingDoc>) || mongoose.model<BookingDoc>("Booking", BookingSchema);
