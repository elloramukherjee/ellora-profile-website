import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";
import { CRM_SERVICES, LEAD_SOURCES, LEAD_STATUSES, PRIORITIES } from "@/lib/crm/constants";

const LeadSchema = new Schema(
  {
    number: { type: Number, required: true, unique: true }, // shown as L-0001
    contactId: { type: Schema.Types.ObjectId, ref: "Contact", required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // Copied from the contact for fast lists; kept in step when the contact changes.
    name: { type: String, trim: true, maxlength: 120, default: "" },
    company: { type: String, trim: true, maxlength: 120, default: "" },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    service: { type: String, enum: CRM_SERVICES, default: "other" },
    source: { type: String, enum: LEAD_SOURCES, required: true },
    budget: { type: String, trim: true, maxlength: 60, default: "" },
    value: { type: Number, min: 0, max: 1e10, default: 0 }, // estimated value in INR
    priority: { type: String, enum: PRIORITIES, default: "medium" },
    status: { type: String, enum: LEAD_STATUSES, default: "new" },
    assignedTo: { type: String, lowercase: true, maxlength: 254, default: "" },
    nextFollowUp: { type: Date, default: null },
    notes: { type: String, maxlength: 5000, default: "" },
    statusChangedAt: { type: Date, default: () => new Date() },
    wonAt: { type: Date, default: null },
    lostAt: { type: Date, default: null },
    lostReason: { type: String, maxlength: 300, default: "" },
    // Where it came from, e.g. { kind: "booking", id: "<booking id>" }. Unique, so retries never duplicate.
    sourceRef: {
      kind: { type: String, default: undefined },
      id: { type: String, default: undefined },
    },
  },
  { timestamps: true, collection: "leads" },
);

LeadSchema.index({ status: 1, updatedAt: -1 });
LeadSchema.index({ contactId: 1, createdAt: -1 });
LeadSchema.index({ source: 1, createdAt: -1 });
LeadSchema.index({ service: 1 });
LeadSchema.index({ nextFollowUp: 1 });
LeadSchema.index({ createdAt: -1 });
LeadSchema.index({ email: 1 });
LeadSchema.index(
  { "sourceRef.kind": 1, "sourceRef.id": 1 },
  { unique: true, partialFilterExpression: { "sourceRef.id": { $type: "string" } } },
);

export type LeadDoc = InferSchemaType<typeof LeadSchema> & { _id: Types.ObjectId };

export const Lead: Model<LeadDoc> = (mongoose.models.Lead as Model<LeadDoc>) || mongoose.model<LeadDoc>("Lead", LeadSchema);
