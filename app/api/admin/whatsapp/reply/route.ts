import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { HttpError, ipHash, ok, readJson } from "@/lib/crm/http";
import { whatsappReply } from "@/lib/crm/schemas";
import { rateLimit } from "@/lib/rateLimit";
import { sendReply } from "@/services/crm/whatsappService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sends a reply the admin wrote (or edited) and confirmed. There is no automatic sending. */
export const POST = adminRoute(async (req, { session }) => {
  if (!rateLimit(`wa-send:${session.id}`, 30, 10 * 60_000)) throw new HttpError(429, "Too many messages sent. Please wait a few minutes.");
  const { to, text } = await readJson(req, whatsappReply, 20_000);
  const r = await sendReply(to, text, session.email);
  await audit({ action: "whatsapp.sent", actor: session.email, target: to, detail: `${text.length} characters`, ipHash: ipHash(req) });
  return ok(r, 201);
});
