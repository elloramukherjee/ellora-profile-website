import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { HttpError, ipHash, ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { contactInput } from "@/lib/crm/schemas";
import { connectToDatabase } from "@/lib/mongodb";
import { Contact } from "@/models/crm/Contact";
import { deleteContact, updateContact } from "@/services/crm/contactService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute(async (_req, { params }) => {
  await connectToDatabase();
  const c = await Contact.findById(idParam(params)).lean();
  if (!c) throw new HttpError(404, "Contact not found.");
  return ok({ contact: JSON.parse(JSON.stringify(c)) });
});

export const PATCH = adminRoute(async (req, { params, session }) => {
  const input = await readJson(req, contactInput);
  const c = await updateContact(idParam(params), input, session.email);
  return ok({ contact: JSON.parse(JSON.stringify(c)) });
});

export const DELETE = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const r = await deleteContact(id);
  await audit({
    action: "contact.deleted",
    actor: session.email,
    target: id,
    detail: `${r.leads} leads, ${r.tasks} follow-ups, ${r.activities} timeline entries`,
    ipHash: ipHash(req),
  });
  return ok({ deleted: r });
});
