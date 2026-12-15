import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { cancelImport } from "@/services/crm/importService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cancels an unfinished import and removes the uploaded rows. */
export const DELETE = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  await cancelImport(id);
  await audit({ action: "import.cancelled", actor: session.email, target: id, ipHash: ipHash(req) });
  return ok();
});
