import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { filtersFrom } from "@/lib/crm/params";
import { contactCreate } from "@/lib/crm/schemas";
import { createContact, listContacts } from "@/services/crm/contactService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute(async (req) => {
  const result = await listContacts(filtersFrom(req.nextUrl.searchParams));
  return ok(JSON.parse(JSON.stringify(result)));
});

export const POST = adminRoute(async (req, { session }) => {
  const { contact, allowDuplicate } = await readJson(req, contactCreate);
  const doc = await createContact(contact, { allowDuplicate, actor: session.email });
  return ok({ id: doc._id.toString() }, 201);
});
