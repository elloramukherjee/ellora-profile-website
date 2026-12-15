import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { gmailAction } from "@/lib/crm/schemas";
import { linkMessage, reclassifyMessage, setMessageReview } from "@/services/crm/gmailService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Ignore / restore an email, link it to an existing contact, or have Gemini sort it again. */
export const POST = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const body = await readJson(req, gmailAction, 2_000);
  if (body.action === "link") return ok(await linkMessage(id, body.contactId, session.email));
  if (body.action === "classify") {
    await reclassifyMessage(id);
    return ok();
  }
  await setMessageReview(id, body.action, session.email);
  return ok();
});
