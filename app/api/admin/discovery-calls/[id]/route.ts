import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { discoveryCallUpdate } from "@/lib/crm/schemas";
import { deleteDiscoveryCall, updateDiscoveryCall } from "@/services/crm/discoveryCallService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Changes a discovery call's status (Pending, Confirmed, Completed, Cancelled) in MongoDB. */
export const PATCH = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const { status } = await readJson(req, discoveryCallUpdate);
  await updateDiscoveryCall(id, status, session.email);
  await audit({ action: "discovery_call.updated", actor: session.email, target: id, detail: status, ipHash: ipHash(req) });
  return ok();
});

/** Deletes the booking record from MongoDB (the CRM contact and lead stay). */
export const DELETE = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  await deleteDiscoveryCall(id, session.email);
  await audit({ action: "discovery_call.deleted", actor: session.email, target: id, ipHash: ipHash(req) });
  return ok();
});
