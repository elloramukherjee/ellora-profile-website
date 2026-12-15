import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { importSetup } from "@/lib/crm/schemas";
import { previewImport } from "@/services/crm/importService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Checks every row with the chosen mapping and reports what would happen. Saves nothing to the CRM. */
export const POST = adminRoute(async (req, { params }) => {
  const { mapping, options } = await readJson(req, importSetup, 20_000);
  return ok(await previewImport(idParam(params), mapping, options));
});
