import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { normalizeEmail, normalizePhone } from "@/lib/crm/normalize";
import { IMPORT_FIELDS, suggestMapping } from "@/lib/crm/import/fields";
import { parseSpreadsheet } from "@/lib/crm/import/parse";
import { buildRow, type BuiltRow, type ImportOptions, type Mapping } from "@/lib/crm/import/rows";
import { Contact } from "@/models/crm/Contact";
import { Lead } from "@/models/crm/Lead";
import { ImportJob, type ImportJobDoc } from "@/models/crm/ImportJob";
import { findDuplicate, getCrmSettings, upsertContact } from "./contactService";
import { createLeadForContact } from "./leadService";

const BATCH = 100; // rows per request while importing
const MAX_PROBLEMS = 5000;
const DAY = 24 * 3600e3;

/** Unfinished imports keep the file's rows for 24 hours at most. */
export async function expireOldImports() {
  await ImportJob.updateMany(
    { status: { $in: ["uploaded", "importing"] }, updatedAt: { $lt: new Date(Date.now() - DAY) } },
    { $set: { status: "expired", rows: [], rowNumbers: [] } },
  );
}

export async function createImport(buf: Buffer, fileName: string, sheet: string | undefined, actor: string) {
  await connectToDatabase();
  const parsed = parseSpreadsheet(buf, fileName, sheet);
  const job = await ImportJob.create({
    fileName: fileName.slice(0, 200),
    fileSize: buf.length,
    fileType: parsed.fileType,
    sheetName: parsed.sheetName,
    headers: parsed.headers,
    rows: parsed.rows,
    rowNumbers: parsed.rowNumbers,
    rowCount: parsed.rows.length,
    actor,
  });
  return {
    id: job._id.toString(),
    fileName: job.fileName,
    sheetName: parsed.sheetName,
    sheetNames: parsed.sheetNames,
    headers: parsed.headers,
    rowCount: parsed.rows.length,
    sample: parsed.rows.slice(0, 5),
    suggested: suggestMapping(parsed.headers),
  };
}

const rowsOf = (job: ImportJobDoc) => (job.rows ?? []) as unknown as string[][];

async function loadJob(id: string) {
  await connectToDatabase();
  const job = await ImportJob.findById(id).lean();
  if (!job) throw new HttpError(404, "This import no longer exists.");
  return job as ImportJobDoc;
}

function checkMapping(job: ImportJobDoc, mapping: Mapping) {
  const n = job.headers.length;
  const used = new Set<number>();
  for (const [k, i] of Object.entries(mapping)) {
    if (i === undefined) continue;
    if (!Number.isInteger(i) || i < 0 || i >= n) throw new HttpError(422, `The column chosen for "${k}" does not exist.`);
    if (used.has(i)) throw new HttpError(422, `"${job.headers[i]}" is mapped to two fields. Map each column once.`);
    used.add(i);
  }
  if (mapping.name === undefined && mapping.firstName === undefined) throw new HttpError(422, "Choose the column that holds the name (Full name, or First name).");
  if (mapping.email === undefined && mapping.phone === undefined && mapping.whatsapp === undefined) {
    throw new HttpError(422, "Choose a column for Email, Phone or WhatsApp, so contacts can be matched and reached.");
  }
}

type Analysis = {
  built: BuiltRow[];
  inFile: Map<number, string>; // row index -> reason
  existing: Map<number, { id: string; name: string }>;
};

/** Validates every row and finds duplicates, inside the file and against the CRM. Nothing is saved. */
async function analyse(job: ImportJobDoc, mapping: Mapping, options: ImportOptions): Promise<Analysis> {
  const settings = await getCrmSettings();
  const built = rowsOf(job).map((r) => buildRow(r, mapping, options));
  const keysOf = (b: BuiltRow) => {
    if (!b.contact) return [] as string[];
    const k: string[] = [];
    if (settings.duplicateMatchEmail && b.contact.email) k.push(`e:${normalizeEmail(b.contact.email)}`);
    if (settings.duplicateMatchPhone) {
      for (const p of new Set([normalizePhone(b.contact.phone), normalizePhone(b.contact.whatsapp)])) if (p) k.push(`p:${p}`);
    }
    return k;
  };

  const inFile = new Map<number, string>();
  const firstSeen = new Map<string, number>();
  built.forEach((b, i) => {
    if (b.error) return;
    for (const k of keysOf(b)) {
      const prev = firstSeen.get(k);
      if (prev !== undefined) {
        inFile.set(i, `Same ${k.startsWith("e:") ? "email" : "phone number"} as row ${job.rowNumbers[prev] ?? prev + 2} in this file.`);
        return;
      }
    }
    for (const k of keysOf(b)) firstSeen.set(k, i);
  });

  // One query for all possible matches in the CRM.
  const emails = [...firstSeen.keys()].filter((k) => k.startsWith("e:")).map((k) => k.slice(2));
  const phones = [...firstSeen.keys()].filter((k) => k.startsWith("p:")).map((k) => k.slice(2));
  const or: Record<string, unknown>[] = [];
  if (emails.length) or.push({ email: { $in: emails } });
  if (phones.length) or.push({ phoneNormalized: { $in: phones } }, { whatsappNormalized: { $in: phones } });
  const found = or.length ? await Contact.find({ $or: or }).select("name email phoneNormalized whatsappNormalized").lean() : [];
  const byKey = new Map<string, { id: string; name: string }>();
  for (const c of found) {
    const v = { id: c._id.toString(), name: c.name };
    if (c.email) byKey.set(`e:${c.email}`, v);
    if (c.phoneNormalized) byKey.set(`p:${c.phoneNormalized}`, v);
    if (c.whatsappNormalized) byKey.set(`p:${c.whatsappNormalized}`, v);
  }
  const existing = new Map<number, { id: string; name: string }>();
  built.forEach((b, i) => {
    if (b.error || inFile.has(i)) return;
    const hit = keysOf(b).map((k) => byKey.get(k)).find(Boolean);
    if (hit) existing.set(i, hit);
  });
  return { built, inFile, existing };
}

export async function previewImport(id: string, mapping: Mapping, options: ImportOptions) {
  const job = await loadJob(id);
  if (job.status !== "uploaded") throw new HttpError(409, "This import has already started or finished.");
  checkMapping(job, mapping);
  const { built, inFile, existing } = await analyse(job, mapping, options);
  await ImportJob.updateOne({ _id: job._id }, { $set: { mapping, options } });

  const rowNo = (i: number) => job.rowNumbers[i] ?? i + 2;
  const invalid = built.map((b, i) => [b, i] as const).filter(([b]) => b.error);
  const willSkipExisting = options.duplicateMode === "skip";
  const issues = [
    ...invalid.map(([b, i]) => ({ row: rowNo(i), kind: "error" as const, reason: b.error! })),
    ...[...inFile].map(([i, reason]) => ({ row: rowNo(i), kind: "duplicate" as const, reason })),
    ...[...existing].map(([i, c]) => ({
      row: rowNo(i),
      kind: "existing" as const,
      reason: `Already in the CRM as ${c.name}. ${willSkipExisting ? "Will be skipped." : options.duplicateMode === "fill" ? "Missing details will be filled in." : "Their details will be updated."}`,
    })),
  ].sort((a, b) => a.row - b.row);

  const newCount = built.length - invalid.length - inFile.size - existing.size;
  return {
    total: built.length,
    newContacts: newCount,
    existing: existing.size,
    inFileDuplicates: inFile.size,
    invalid: invalid.length,
    willImport: newCount + (willSkipExisting ? 0 : existing.size),
    leads: options.createLeads ? newCount + (willSkipExisting ? 0 : existing.size) : 0,
    issues: issues.slice(0, 300),
    issuesTotal: issues.length,
    preview: built.slice(0, 8).map((b, i) => ({
      row: rowNo(i),
      name: b.contact?.name ?? "",
      email: b.contact?.email ?? "",
      phone: b.contact?.phone || b.contact?.whatsapp || "",
      company: b.contact?.company ?? "",
      service: b.lead?.service ?? "",
      stage: b.lead?.status ?? "",
      value: b.lead?.value ?? 0,
      outcome: b.error ? "error" : inFile.has(i) ? "duplicate" : existing.has(i) ? "existing" : "new",
      note: b.error ?? inFile.get(i) ?? (existing.has(i) ? `Matches ${existing.get(i)!.name}` : ""),
    })),
  };
}

/** Starts the import (first call) and imports the next batch of rows; call until done. */
export async function runImportBatch(id: string, start: { mapping: Mapping; options: ImportOptions } | null, actor: string) {
  let job = await loadJob(id);
  if (job.status === "uploaded") {
    if (!start) throw new HttpError(422, "Choose the column mapping first.");
    checkMapping(job, start.mapping);
    const { inFile } = await analyse(job, start.mapping, start.options);
    const res = await ImportJob.updateOne(
      { _id: job._id, status: "uploaded" },
      { $set: { status: "importing", mapping: start.mapping, options: start.options, cursor: 0, skip: Object.fromEntries([...inFile].map(([i, r]) => [String(i), r])) } },
    );
    if (res.modifiedCount === 0) throw new HttpError(409, "This import was started in another tab.");
    job = await loadJob(id);
  }
  if (job.status === "completed") return progress(job);
  if (job.status !== "importing") throw new HttpError(409, job.status === "expired" ? "This import expired. Upload the file again." : "This import was cancelled.");

  // One batch at a time, even if two tabs call at once.
  const now = new Date();
  const claimed = await ImportJob.findOneAndUpdate(
    { _id: job._id, status: "importing", $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
    { $set: { lockedUntil: new Date(now.getTime() + 2 * 60_000) } },
    { new: true },
  ).lean();
  if (!claimed) return progress(job);
  job = claimed as ImportJobDoc;

  const mapping = job.mapping as Mapping;
  const options = job.options as ImportOptions;
  const skip = (job.skip ?? {}) as Record<string, string>;
  const counts = { created: 0, updated: 0, unchanged: 0, skipped: 0, failed: 0, leads: 0 };
  const problems: { row: number; kind: string; reason: string; values: string[] }[] = [];
  const end = Math.min(job.cursor + BATCH, job.rowCount);
  const rows = rowsOf(job);

  for (let i = job.cursor; i < end; i++) {
    const row = rows[i] ?? [];
    const rowNo = job.rowNumbers[i] ?? i + 2;
    const problem = (kind: string, reason: string) => problems.push({ row: rowNo, kind, reason, values: row });
    if (skip[String(i)]) {
      counts.skipped++;
      problem("duplicate", skip[String(i)]);
      continue;
    }
    const b = buildRow(row, mapping, options);
    if (b.error || !b.contact) {
      counts.failed++;
      problem("error", b.error ?? "Could not read this row.");
      continue;
    }
    try {
      const dup = await findDuplicate(b.contact);
      if (dup && options.duplicateMode === "skip") {
        counts.skipped++;
        problem("existing", `Already in the CRM as ${dup.name}; skipped.`);
        continue;
      }
      const { contact, created, changed } = await upsertContact(b.contact, {
        overwrite: options.duplicateMode === "overwrite",
        actor,
        activityDescription: `Imported from ${job.fileName} (row ${rowNo}).`,
      });
      if (created) counts.created++;
      else if (changed.length) counts.updated++;
      else counts.unchanged++;

      if (options.createLeads && b.lead) {
        const sourceRef = { kind: "import", id: `${job._id}:${i}` };
        if (!(await Lead.exists({ "sourceRef.kind": "import", "sourceRef.id": sourceRef.id }))) {
          await createLeadForContact(contact, { ...b.lead, source: "import", sourceRef }, actor);
          counts.leads++;
        }
      }
    } catch (err) {
      console.error("[crm] import row failed:", err instanceof Error ? err.message : err);
      counts.failed++;
      problem("error", "Could not be saved. Try importing this row again.");
    }
  }

  const done = end >= job.rowCount;
  const inc = Object.fromEntries(Object.entries(counts).map(([k, v]) => [`summary.${k}`, v]));
  await ImportJob.updateOne(
    { _id: job._id },
    {
      $inc: inc,
      $push: { problems: { $each: problems, $slice: MAX_PROBLEMS } },
      $set: { cursor: end, lockedUntil: null, ...(done ? { status: "completed", completedAt: new Date(), rows: [], rowNumbers: [] } : {}) },
    },
  );
  return progress(await loadJob(id), done);
}

function progress(job: ImportJobDoc, finishedNow = false) {
  const s: Partial<Record<"created" | "updated" | "unchanged" | "skipped" | "failed" | "leads", number>> = job.summary ?? {};
  return {
    finishedNow,
    status: job.status,
    processed: job.status === "completed" ? job.rowCount : job.cursor,
    total: job.rowCount,
    summary: { created: s.created ?? 0, updated: s.updated ?? 0, unchanged: s.unchanged ?? 0, skipped: s.skipped ?? 0, failed: s.failed ?? 0, leads: s.leads ?? 0 },
    problems: job.problems?.length ?? 0,
    done: job.status === "completed",
  };
}

export async function cancelImport(id: string) {
  const job = await loadJob(id);
  if (job.status === "completed") throw new HttpError(409, "This import has finished. Imported contacts stay; delete them from Contacts if needed.");
  await ImportJob.updateOne({ _id: job._id }, { $set: { status: "cancelled", rows: [], rowNumbers: [], lockedUntil: null } });
}

export async function listImports(limit = 30) {
  await connectToDatabase();
  await expireOldImports();
  return ImportJob.find().sort({ createdAt: -1 }).limit(limit).select("-rows -rowNumbers -problems.values -skip").lean();
}

export async function importProblems(id: string) {
  const job = await loadJob(id);
  return { fileName: job.fileName, headers: job.headers, problems: job.problems ?? [] };
}

export const IMPORT_FIELD_LIST = IMPORT_FIELDS;
export const isObjectId = (id: string) => Types.ObjectId.isValid(id);
