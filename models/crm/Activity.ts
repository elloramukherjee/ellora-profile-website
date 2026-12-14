import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";
import { ACTIVITY_TYPES, LEAD_SOURCES } from "@/lib/crm/constants";

/** The unified timeline: one entry per thing that happened to a contact or lead. */
const ActivitySchema = new Schema(
  {
    contactId: { type: Schema.Types.ObjectId, ref: "Contact", default: null },
    leadId: { type: Schema.Types.ObjectId, ref: "Lead", default: null },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    source: { type: String, enum: [...LEAD_SOURCES, "system"], default: "manual" },
    description: { type: String, maxlength: 2000, default: "" },
    // Related record, e.g. { kind: "task", id } or { kind: "booking", id }
    ref: {
      kind: { type: String, default: undefined },
      id: { type: String, default: undefined },
    },
    meta: { type: Schema.Types.Mixed, default: undefined }, // e.g. { from: "new", to: "qualified" }
    actor: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "activities" },
);

ActivitySchema.index({ contactId: 1, createdAt: -1 });
ActivitySchema.index({ leadId: 1, createdAt: -1 });
ActivitySchema.index({ type: 1, createdAt: -1 });
ActivitySchema.index({ createdAt: -1 });

export type ActivityDoc = InferSchemaType<typeof ActivitySchema> & { _id: Types.ObjectId; createdAt: Date };

export const Activity: Model<ActivityDoc> =
  (mongoose.models.Activity as Model<ActivityDoc>) || mongoose.model<ActivityDoc>("Activity", ActivitySchema);
