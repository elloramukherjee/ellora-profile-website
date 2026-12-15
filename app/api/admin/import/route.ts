import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { HttpError, ipHash, ok } from "@/lib/crm/http";
import { IMPORT_LIMITS } from "@/lib/crm/import/fields";
import { createImport } from "@/services/crm/importService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Upload a spreadsheet: it is read and checked on the server; nothing is imported yet. */
export const POST = adminRoute(async (req, { session }) => {
  if (!req.headers.get("content-type")?.includes("multipart/form-data")) throw new HttpError(415, "Unsupported content type.");
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > IMPORT_LIMITS.maxBytes + 64 * 1024) throw new HttpError(413, "The file is larger than 5 MB. Please split it into smaller files.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "The upload could not be read. Please try again.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file to upload.");
  if (file.size > IMPORT_LIMITS.maxBytes) throw new HttpError(413, "The file is larger than 5 MB. Please split it into smaller files.");
  const sheet = typeof form.get("sheet") === "string" ? String(form.get("sheet")).slice(0, 100) : undefined;
  const name = (file.name || "upload").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200);

  const result = await createImport(Buffer.from(await file.arrayBuffer()), name, sheet, session.email);
  await audit({ action: "import.uploaded", actor: session.email, target: result.id, detail: `${name} · ${result.rowCount} rows`, ipHash: ipHash(req) });
  return ok(result);
});
