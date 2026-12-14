import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";
import { CONTACT_STATUSES, CRM_SERVICES, LEAD_SOURCES } from "@/lib/crm/constants";

const ContactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    phoneNormalized: { type: String, default: "" },
    whatsapp: { type: String, trim: true, maxlength: 30, default: "" },
    whatsappNormalized: { type: String, default: "" },
    company: { type: String, trim: true, maxlength: 120, default: "" },
    website: { type: String, trim: true, maxlength: 200, default: "" },
    industry: { type: String, trim: true, maxlength: 80, default: "" },
    location: { type: String, trim: true, maxlength: 120, default: "" },
    source: { type: String, enum: LEAD_SOURCES, required: true },
    services: { type: [String], enum: CRM_SERVICES, default: [] },
    status: { type: String, enum: CONTACT_STATUSES, default: "prospect" },
    tags: { type: [String], default: [] },
    notes: { type: String, maxlength: 5000, default: "" },
    lastActivityAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: "contacts" },
);

ContactSchema.index({ email: 1 });
ContactSchema.index({ phoneNormalized: 1 });
ContactSchema.index({ whatsappNormalized: 1 });
ContactSchema.index({ source: 1, createdAt: -1 });
ContactSchema.index({ status: 1 });
ContactSchema.index({ createdAt: -1 });
ContactSchema.index({ tags: 1 });

export type ContactDoc = InferSchemaType<typeof ContactSchema> & { _id: Types.ObjectId };

export const Contact: Model<ContactDoc> =
  (mongoose.models.Contact as Model<ContactDoc>) || mongoose.model<ContactDoc>("Contact", ContactSchema);
