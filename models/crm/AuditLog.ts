import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Security audit trail: logins, logouts, integration changes, imports, deletions.
 * Never store tokens, passwords or message bodies here.
 * Entries expire after 365 days.
 */
const AuditLogSchema = new Schema(
  {
    action: { type: String, required: true, maxlength: 80 },
    actor: { type: String, default: "", maxlength: 254 },
    outcome: { type: String, enum: ["success", "failure"], default: "success" },
    target: { type: String, default: "", maxlength: 200 },
    detail: { type: String, default: "", maxlength: 500 },
    ipHash: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "auditLog" },
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });

export type AuditLogDoc = InferSchemaType<typeof AuditLogSchema>;

export const AuditLog: Model<AuditLogDoc> =
  (mongoose.models.AuditLog as Model<AuditLogDoc>) || mongoose.model<AuditLogDoc>("AuditLog", AuditLogSchema);
