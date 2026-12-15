import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { importBatch } from "@/lib/crm/schemas";
import { runImportBatch } from "@/services/crm/importService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Imports the next batch of rows into MongoDB. The browser calls this until `done` is true. */
export const POST = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const { start } = await readJson(req, importBatch, 20_000);
  const p = await runImportBatch(id, start ?? null, session.email);
  if (start) await audit({ action: "import.started", actor: session.email, target: id, detail: `${p.total} rows`, ipHash: ipHash(req) });
  if (p.finishedNow) {
    const s = p.summary;
    await audit({ action: "import.completed", actor: session.email, target: id, detail: `${s.created} new, ${s.updated} updated, ${s.skipped} skipped, ${s.failed} failed, ${s.leads} leads`, ipHash: ipHash(req) });
  }
  return ok(p);
});
