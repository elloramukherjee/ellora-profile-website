import { adminRoute } from "@/lib/crm/auth/guard";
import { HttpError, ok, readJson } from "@/lib/crm/http";
import { whatsappSuggest } from "@/lib/crm/schemas";
import { rateLimit } from "@/lib/rateLimit";
import { suggestWhatsAppReply } from "@/services/crm/whatsappService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** An AI-written draft for the admin to edit. It is returned as text and never sent from here. */
export const POST = adminRoute(async (req, { session }) => {
  if (!rateLimit(`wa-suggest:${session.id}`, 30, 10 * 60_000)) throw new HttpError(429, "Too many suggestions. Please wait a few minutes.");
  const { to } = await readJson(req, whatsappSuggest, 2_000);
  return ok({ text: await suggestWhatsAppReply(to) });
});
