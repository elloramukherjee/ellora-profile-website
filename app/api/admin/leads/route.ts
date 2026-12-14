import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { filtersFrom } from "@/lib/crm/params";
import { leadCreate } from "@/lib/crm/schemas";
import { createLead, listLeads } from "@/services/crm/leadService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute(async (req) => {
  const result = await listLeads(filtersFrom(req.nextUrl.searchParams));
  return ok(JSON.parse(JSON.stringify(result)));
});

export const POST = adminRoute(async (req, { session }) => {
  const input = await readJson(req, leadCreate);
  const lead = await createLead(input, session.email);
  return ok({ id: lead._id.toString(), number: lead.number }, 201);
});
