import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";
import { PRIORITIES } from "@/lib/crm/constants";

/** Follow-ups. Reminders only show inside the CRM; nothing is sent automatically. */
const TaskSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, maxlength: 2000, default: "" },
    contactId: { type: Schema.Types.ObjectId, ref: "Contact", default: null },
    leadId: { type: Schema.Types.ObjectId, ref: "Lead", default: null },
    dueAt: { type: Date, required: true },
    priority: { type: String, enum: PRIORITIES, default: "medium" },
    status: { type: String, enum: ["open", "done"], default: "open" },
    reminderMinutes: { type: Number, min: 0, max: 60 * 24 * 30, default: 0 },
    remindAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    // Where it came from, e.g. { kind: "booking", id } — unique so retries never duplicate.
    sourceRef: {
      kind: { type: String, default: undefined },
      id: { type: String, default: undefined },
    },
  },
  { timestamps: true, collection: "tasks" },
);

TaskSchema.index({ status: 1, dueAt: 1 });
TaskSchema.index({ contactId: 1, dueAt: 1 });
TaskSchema.index({ leadId: 1, dueAt: 1 });
TaskSchema.index({ remindAt: 1 });
TaskSchema.index(
  { "sourceRef.kind": 1, "sourceRef.id": 1 },
  { unique: true, partialFilterExpression: { "sourceRef.id": { $type: "string" } } },
);

export type TaskDoc = InferSchemaType<typeof TaskSchema> & { _id: Types.ObjectId };

export const Task: Model<TaskDoc> = (mongoose.models.Task as Model<TaskDoc>) || mongoose.model<TaskDoc>("Task", TaskSchema);
