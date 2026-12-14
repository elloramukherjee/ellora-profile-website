import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** CRM preferences, stored as a single document with _id "crm". */
const CrmSettingSchema = new Schema(
  {
    _id: { type: String, default: "crm" },
    duplicateMatchEmail: { type: Boolean, default: true },
    duplicateMatchPhone: { type: Boolean, default: true },
    defaultReminderMinutes: { type: Number, default: 24 * 60 },
    websiteFollowUpDays: { type: Number, min: 0, max: 14, default: 1 },
  },
  { timestamps: true, collection: "crmSettings" },
);

export type CrmSettingDoc = InferSchemaType<typeof CrmSettingSchema>;

export const CrmSetting: Model<CrmSettingDoc> =
  (mongoose.models.CrmSetting as Model<CrmSettingDoc>) || mongoose.model<CrmSettingDoc>("CrmSetting", CrmSettingSchema);
