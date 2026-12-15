import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, publicOrigin } from "@/lib/crm/http";
import { gmailRedirectUri } from "@/lib/crm/google";
import { startGmailConnect } from "@/services/crm/gmailService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts the Google sign-in. Returns the Google URL; the browser goes there next. */
export const POST = adminRoute(async (req, { session }) => {
  const url = await startGmailConnect(session.id, gmailRedirectUri(publicOrigin(req)));
  return ok({ url });
});
