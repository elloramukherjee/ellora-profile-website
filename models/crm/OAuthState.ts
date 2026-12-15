import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** One-time OAuth "state" (stored hashed) tied to the admin session that started it; expires in 10 minutes. */
const OAuthStateSchema = new Schema(
  {
    _id: { type: String, required: true }, // sha256 of the state value
    provider: { type: String, required: true },
    sessionId: { type: String, required: true },
    verifier: { type: String, required: true }, // PKCE code verifier, encrypted
    redirectUri: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "oauthStates", _id: false },
);
OAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type OAuthStateDoc = InferSchemaType<typeof OAuthStateSchema> & { _id: string };
export const OAuthState: Model<OAuthStateDoc> =
  (mongoose.models.OAuthState as Model<OAuthStateDoc>) || mongoose.model<OAuthStateDoc>("OAuthState", OAuthStateSchema);
