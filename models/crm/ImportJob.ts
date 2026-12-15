import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";

/**
 * One spreadsheet import. The file's rows are kept only until the import finishes, is
 * cancelled, or is left unfinished for 24 hours; then they are removed and only the summary
 * and the problem rows (for the error report) remain.
 */
const ImportJobSchema = new Schema(
  {
    fileName: { type: String, required: true, maxlength: 200 },
    fileSize: { type: Number, default: 0 },
    fileType: { type: String, enum: ["xlsx", "xls", "csv"], required: true },
    sheetName: { type: String, default: "" },
    headers: { type: [String], default: [] },
    rows: { type: [[String]], default: [] },
    rowNumbers: { type: [Number], default: [] },
    rowCount: { type: Number, default: 0 },
    mapping: { type: Schema.Types.Mixed, default: {} },
    options: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ["uploaded", "importing", "completed", "cancelled", "expired"], default: "uploaded" },
    cursor: { type: Number, default: 0 }, // next row to import
    lockedUntil: { type: Date, default: null }, // one batch at a time
    skip: { type: Schema.Types.Mixed, default: {} }, // row index -> reason (duplicates inside the file)
    summary: {
      created: { type: Number, default: 0 },
      updated: { type: Number, default: 0 },
      unchanged: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      leads: { type: Number, default: 0 },
    },
    problems: { type: [{ row: Number, kind: String, reason: String, values: [String] }], default: [] },
    actor: { type: String, default: "" },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "imports", minimize: false },
);

ImportJobSchema.index({ createdAt: -1 });
ImportJobSchema.index({ status: 1, createdAt: 1 });

export type ImportJobDoc = InferSchemaType<typeof ImportJobSchema> & { _id: Types.ObjectId };

export const ImportJob: Model<ImportJobDoc> =
  (mongoose.models.ImportJob as Model<ImportJobDoc>) || mongoose.model<ImportJobDoc>("ImportJob", ImportJobSchema);
