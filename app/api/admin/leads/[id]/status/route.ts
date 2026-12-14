import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { leadStatusChange } from "@/lib/crm/schemas";
import { changeLeadStatus } from "@/services/crm/leadService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Used by the pipeline board (drag and drop) and the lead page's status menu. */
export const POST = adminRoute(async (req, { params, session }) => {
  const { status, lostReason } = await readJson(req, leadStatusChange);
  const lead = await changeLeadStatus(idParam(params), status, { lostReason, actor: session.email });
  return ok({ status: lead.status });
});
