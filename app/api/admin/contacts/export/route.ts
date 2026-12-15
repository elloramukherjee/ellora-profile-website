import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { csvResponse, toCsv } from "@/lib/crm/csv";
import { toXlsx, xlsxResponse } from "@/lib/crm/xlsx";
import { ipHash } from "@/lib/crm/http";
import { filtersFrom } from "@/lib/crm/params";
import { CONTACT_STATUS_LABELS, SERVICE_LABELS, SOURCE_LABELS, label } from "@/lib/crm/constants";
import { connectToDatabase } from "@/lib/mongodb";
import { Contact } from "@/models/crm/Contact";
import { contactQuery } from "@/services/crm/contactService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNS = [
  { key: "name", label: "Full Name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "company", label: "Company" },
  { key: "website", label: "Website" },
  { key: "industry", label: "Industry" },
  { key: "location", label: "Location" },
  { key: "source", label: "Lead Source" },
  { key: "services", label: "Interested Services" },
  { key: "status", label: "Status" },
  { key: "tags", label: "Tags" },
  { key: "notes", label: "Notes" },
  { key: "createdAt", label: "Created" },
  { key: "updatedAt", label: "Updated" },
];

export const GET = adminRoute(async (req, { session }) => {
  await connectToDatabase();
  const docs = await Contact.find(contactQuery(filtersFrom(req.nextUrl.searchParams))).sort({ createdAt: -1 }).limit(20000).lean();
  const rows = docs.map((c) => ({
    ...c,
    source: label(SOURCE_LABELS, c.source),
    status: label(CONTACT_STATUS_LABELS, c.status),
    services: (c.services ?? []).map((s) => label(SERVICE_LABELS, s)),
  }));
  const xlsx = req.nextUrl.searchParams.get("format") === "xlsx";
  await audit({ action: "contacts.exported", actor: session.email, detail: `${rows.length} rows${xlsx ? " (Excel)" : ""}`, ipHash: ipHash(req) });
  const name = `ellora-contacts-${new Date().toISOString().slice(0, 10)}`;
  const data = rows as unknown as Record<string, unknown>[];
  return xlsx ? xlsxResponse(`${name}.xlsx`, toXlsx([{ name: "Contacts", columns: COLUMNS, rows: data }])) : csvResponse(`${name}.csv`, toCsv(COLUMNS, data));
});
