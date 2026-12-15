import { adminRoute } from "@/lib/crm/auth/guard";
import { csvResponse, toCsv } from "@/lib/crm/csv";
import { toXlsx, xlsxResponse } from "@/lib/crm/xlsx";
import { CRM_SERVICES, LEAD_STATUSES, LEAD_STATUS_LABELS, PRIORITY_LABELS, PRIORITIES, SERVICE_LABELS } from "@/lib/crm/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNS = [
  "Full Name", "Email", "Phone", "WhatsApp", "Company", "Website", "Industry", "City", "Tags", "Notes",
  "Interested Service", "Budget", "Lead Value", "Lead Stage", "Priority", "Next Follow-up",
].map((label) => ({ key: label, label }));

/** An empty template with the recognised column names, plus a sheet listing the allowed values. */
export const GET = adminRoute(async (req) => {
  if (req.nextUrl.searchParams.get("format") === "csv") return csvResponse("ellora-crm-import-template.csv", toCsv(COLUMNS, []));
  const n = Math.max(CRM_SERVICES.length, LEAD_STATUSES.length, PRIORITIES.length);
  const help = Array.from({ length: n }, (_, i) => ({
    service: CRM_SERVICES[i] ? SERVICE_LABELS[CRM_SERVICES[i]] : "",
    stage: LEAD_STATUSES[i] ? LEAD_STATUS_LABELS[LEAD_STATUSES[i]] : "",
    priority: PRIORITIES[i] ? PRIORITY_LABELS[PRIORITIES[i]] : "",
  }));
  return xlsxResponse(
    "ellora-crm-import-template.xlsx",
    toXlsx([
      { name: "Contacts", columns: COLUMNS, rows: [] },
      {
        name: "Allowed values",
        columns: [
          { key: "service", label: "Interested Service" },
          { key: "stage", label: "Lead Stage" },
          { key: "priority", label: "Priority" },
        ],
        rows: [
          ...help,
          {},
          { service: "Only Full Name plus an Email, Phone or WhatsApp number are required." },
          { service: "Dates: 2027-01-31 or 31/01/2027. Lead Value: 150000, 1.5 lakh or ₹1,50,000." },
          { service: "Tags: separate several with ; or a comma." },
        ],
      },
    ]),
  );
});
