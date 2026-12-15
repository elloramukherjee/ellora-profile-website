import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * A connected account (one per provider, e.g. _id "gmail"). The refresh token is stored
 * encrypted (lib/crm/crypto.ts) and never sent to the browser.
 */
const IntegrationSchema = new Schema(
  {
    _id: { type: String, required: true },
    account: { type: String, default: "" }, // e.g. the Gmail address
    secret: { type: String, default: "" }, // encrypted refresh token
    scope: { type: String, default: "" },
    status: { type: String, enum: ["connected", "error"], default: "connected" },
    lastError: { type: String, default: "" },
    connectedAt: { type: Date, default: () => new Date() },
    connectedBy: { type: String, default: "" },
    cursor: { type: String, default: "" }, // Gmail historyId of the last sync
    queue: { type: [String], default: [] }, // message ids found but not yet downloaded
    initialSyncDone: { type: Boolean, default: false },
    lastSyncAt: { type: Date, default: null },
    lastSyncResult: { type: Schema.Types.Mixed, default: null },
    syncLockUntil: { type: Date, default: null },
  },
  { timestamps: true, collection: "integrations", _id: false },
);

export type IntegrationDoc = InferSchemaType<typeof IntegrationSchema> & { _id: string };

export const Integration: Model<IntegrationDoc> =
  (mongoose.models.Integration as Model<IntegrationDoc>) || mongoose.model<IntegrationDoc>("Integration", IntegrationSchema);
