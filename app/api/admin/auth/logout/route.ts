import { audit } from "@/lib/crm/audit";
import { adminRoute } from "@/lib/crm/auth/guard";
import { destroySession } from "@/lib/crm/auth/session";
import { ipHash, ok } from "@/lib/crm/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = adminRoute(async (req, { session }) => {
  await destroySession();
  await audit({ action: "logout", actor: session.email, ipHash: ipHash(req) });
  return ok();
});
