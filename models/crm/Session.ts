import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Admin login sessions. Only a SHA-256 hash of the session token is stored,
 * so a database leak does not reveal usable session cookies.
 * The TTL index removes expired sessions automatically.
 */
const SessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    csrfToken: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    expiresAt: { type: Date, required: true },
    ipHash: { type: String, default: "" },
    userAgent: { type: String, maxlength: 300, default: "" },
  },
  { timestamps: true, collection: "sessions" },
);

SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SessionDoc = InferSchemaType<typeof SessionSchema>;

export const Session: Model<SessionDoc> =
  (mongoose.models.Session as Model<SessionDoc>) || mongoose.model<SessionDoc>("Session", SessionSchema);
