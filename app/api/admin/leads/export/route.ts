import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { csvResponse, toCsv } from "@/lib/crm/csv";
import { toXlsx, xlsxResponse } from "@/lib/crm/xlsx";
import { ipHash } from "@/lib/crm/http";
import { filtersFrom } from "@/lib/crm/params";
import { LEAD_STATUS_LABELS, PRIORITY_LABELS, SERVICE_LABELS, SOURCE_LABELS, label } from "@/lib/crm/constants";
import { connectToDatabase } from "@/lib/mongodb";
import { Lead } from "@/models/crm/Lead";
import { leadCode, leadQuery } from "@/services/crm/leadService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNS = [
  { key: "code", label: "Lead ID" },
  { key: "title", label: "Lead Name" },
  { key: "name", label: "Contact" },
  { key: "company", label: "Company" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "service", label: "Interested Service" },
  { key: "source", label: "Lead Source" },
  { key: "budget", label: "Estimated Budget" },
  { key: "value", label: "Lead Value (INR, estimated)" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "assignedTo", label: "Assigned To" },
  { key: "nextFollowUp", label: "Next Follow-up" },
  { key: "notes", label: "Notes" },
  { key: "createdAt", label: "Created" },
];

export const GET = adminRoute(async (req, { session }) => {
  await connectToDatabase();
  const docs = await Lead.find(leadQuery(filtersFrom(req.nextUrl.searchParams))).sort({ createdAt: -1 }).limit(20000).lean();
  const rows = docs.map((l) => ({
    ...l,
    code: leadCode(l.number),
    service: label(SERVICE_LABELS, l.service),
    source: label(SOURCE_LABELS, l.source),
    priority: label(PRIORITY_LABELS, l.priority),
    status: label(LEAD_STATUS_LABELS, l.status),
  }));
  const xlsx = req.nextUrl.searchParams.get("format") === "xlsx";
  await audit({ action: "leads.exported", actor: session.email, detail: `${rows.length} rows${xlsx ? " (Excel)" : ""}`, ipHash: ipHash(req) });
  const name = `ellora-leads-${new Date().toISOString().slice(0, 10)}`;
  const data = rows as unknown as Record<string, unknown>[];
  return xlsx ? xlsxResponse(`${name}.xlsx`, toXlsx([{ name: "Leads", columns: COLUMNS, rows: data }])) : csvResponse(`${name}.csv`, toCsv(COLUMNS, data));
});
