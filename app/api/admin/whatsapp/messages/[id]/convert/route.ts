import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { gmailConvert } from "@/lib/crm/schemas";
import { convertMessage } from "@/services/crm/messageService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Adds a WhatsApp sender as a contact (or updates the matching one), with an optional lead. */
export const POST = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const { contact, lead } = await readJson(req, gmailConvert, 30_000);
  const r = await convertMessage(id, "whatsapp", { contact, lead }, session.email);
  await audit({
    action: "whatsapp.imported",
    actor: session.email,
    target: r.contactId,
    detail: `${r.createdContact ? "new contact" : "existing contact"}${r.leadId ? " + lead" : ""}`,
    ipHash: ipHash(req),
  });
  return ok(r, 201);
});
