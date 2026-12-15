import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";
import { AI_CATEGORIES, CRM_SERVICES, type AiCategory } from "@/lib/crm/constants";

export { AI_CATEGORIES, type AiCategory };
export const MESSAGE_REVIEW = ["pending", "imported", "linked", "ignored"] as const;

/**
 * An email (and later a WhatsApp message) brought into the CRM. Read-only copies: nothing here
 * is ever sent. The (channel, externalId) pair is unique, so a message is stored once.
 */
const MessageSchema = new Schema(
  {
    channel: { type: String, enum: ["gmail", "whatsapp"], required: true },
    externalId: { type: String, required: true },
    threadId: { type: String, default: "" },
    direction: { type: String, enum: ["in", "out"], default: "in" },
    fromName: { type: String, maxlength: 200, default: "" },
    fromAddress: { type: String, maxlength: 254, default: "" }, // email (lower-case) or phone
    to: { type: [String], default: [] },
    subject: { type: String, maxlength: 500, default: "" },
    snippet: { type: String, maxlength: 500, default: "" },
    body: { type: String, maxlength: 20000, default: "" }, // plain text only
    receivedAt: { type: Date, required: true },
    automated: { type: Boolean, default: false }, // newsletters, notifications, no-reply senders
    // WhatsApp: the other person's number (+country code), for both directions; groups a conversation.
    peer: { type: String, maxlength: 20, default: "" },
    kind: { type: String, maxlength: 30, default: "text" }, // WhatsApp message type (text, image, …)
    // WhatsApp replies you sent: what Meta reported back.
    delivery: {
      status: { type: String, enum: ["", "sent", "delivered", "read", "failed"], default: "" },
      error: { type: String, maxlength: 300, default: "" },
      at: { type: Date, default: null },
    },
    sentBy: { type: String, default: "" },
    contactId: { type: Schema.Types.ObjectId, ref: "Contact", default: null },
    leadId: { type: Schema.Types.ObjectId, ref: "Lead", default: null },
    review: { type: String, enum: MESSAGE_REVIEW, default: "pending" },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: "" },
    ai: {
      category: { type: String, enum: [...AI_CATEGORIES, ""], default: "" },
      confidence: { type: Number, min: 0, max: 1, default: 0 },
      isLead: { type: Boolean, default: false },
      summary: { type: String, maxlength: 600, default: "" },
      extracted: {
        name: { type: String, maxlength: 120, default: "" },
        email: { type: String, maxlength: 254, default: "" },
        phone: { type: String, maxlength: 30, default: "" },
        company: { type: String, maxlength: 120, default: "" },
        service: { type: String, enum: [...CRM_SERVICES, ""], default: "" },
        budget: { type: String, maxlength: 60, default: "" },
        requirement: { type: String, maxlength: 1000, default: "" },
        urgency: { type: String, enum: ["low", "medium", "high", ""], default: "" },
      },
      model: { type: String, default: "" },
      analyzedAt: { type: Date, default: null },
      error: { type: String, maxlength: 300, default: "" },
    },
  },
  { timestamps: true, collection: "messages" },
);

MessageSchema.index({ channel: 1, externalId: 1 }, { unique: true });
MessageSchema.index({ channel: 1, review: 1, receivedAt: -1 });
MessageSchema.index({ contactId: 1, channel: 1, receivedAt: -1 });
MessageSchema.index({ channel: 1, threadId: 1, receivedAt: 1 });
MessageSchema.index({ channel: 1, peer: 1, receivedAt: -1 });

export type MessageDoc = InferSchemaType<typeof MessageSchema> & { _id: Types.ObjectId };
export const Message: Model<MessageDoc> =
  (mongoose.models.Message as Model<MessageDoc>) || mongoose.model<MessageDoc>("Message", MessageSchema);
