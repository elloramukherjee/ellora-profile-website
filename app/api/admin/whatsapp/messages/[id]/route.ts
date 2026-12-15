import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { gmailAction } from "@/lib/crm/schemas";
import { linkMessage, reclassifyMessage, setMessageReview } from "@/services/crm/messageService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Ignore / restore a conversation, link it to a contact, or have Gemini sort a message again. */
export const POST = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const body = await readJson(req, gmailAction, 2_000);
  if (body.action === "link") return ok(await linkMessage(id, "whatsapp", body.contactId, session.email));
  if (body.action === "classify") {
    await reclassifyMessage(id, "whatsapp");
    return ok();
  }
  await setMessageReview(id, "whatsapp", body.action, session.email);
  return ok();
});
