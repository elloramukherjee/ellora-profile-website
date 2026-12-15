import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok } from "@/lib/crm/http";
import { disconnectGmail, gmailStatus } from "@/services/crm/gmailService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute(async () => ok({ status: JSON.parse(JSON.stringify(await gmailStatus())) }));

/** Disconnects Gmail: revokes the token at Google and deletes emails not linked to a contact. */
export const DELETE = adminRoute(async (req, { session }) => {
  const r = await disconnectGmail();
  await audit({ action: "gmail.disconnected", actor: session.email, detail: `${r.removed} unlinked emails deleted, ${r.kept} kept`, ipHash: ipHash(req) });
  return ok(r);
});
