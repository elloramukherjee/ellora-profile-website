import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { HttpError, ipHash, ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { leadUpdate } from "@/lib/crm/schemas";
import { deleteLead, getLeadDetail, leadCode, updateLead } from "@/services/crm/leadService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute(async (_req, { params }) => {
  const detail = await getLeadDetail(idParam(params));
  if (!detail) throw new HttpError(404, "Lead not found.");
  return ok(JSON.parse(JSON.stringify(detail)));
});

export const PATCH = adminRoute(async (req, { params, session }) => {
  const patch = await readJson(req, leadUpdate);
  const lead = await updateLead(idParam(params), patch, session.email);
  return ok({ lead: JSON.parse(JSON.stringify(lead)) });
});

export const DELETE = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const lead = await deleteLead(id);
  await audit({ action: "lead.deleted", actor: session.email, target: `${leadCode(lead.number)} ${id}`, ipHash: ipHash(req) });
  return ok();
});
