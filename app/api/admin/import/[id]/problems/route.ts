import { adminRoute } from "@/lib/crm/auth/guard";
import { csvResponse, toCsv } from "@/lib/crm/csv";
import { idParam } from "@/lib/crm/params";
import { toXlsx, xlsxResponse } from "@/lib/crm/xlsx";
import { importProblems } from "@/services/crm/importService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { error: "Not imported: problem", duplicate: "Skipped: duplicate in file", existing: "Already in CRM" };

/** Error report: every row that was not imported (or matched an existing contact), with the reason and its original values. */
export const GET = adminRoute(async (req, { params }) => {
  const { fileName, headers, problems } = await importProblems(idParam(params));
  const columns = [
    { key: "row", label: "Row" },
    { key: "kind", label: "Result" },
    { key: "reason", label: "Reason" },
    ...headers.map((h, i) => ({ key: `c${i}`, label: h })),
  ];
  const rows = problems.map((p) => ({
    row: p.row,
    kind: KIND[p.kind ?? ""] ?? p.kind,
    reason: p.reason,
    ...Object.fromEntries((p.values ?? []).map((v, i) => [`c${i}`, v])),
  }));
  const base = `import-report-${fileName.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 60)}`;
  if (req.nextUrl.searchParams.get("format") === "xlsx") return xlsxResponse(`${base}.xlsx`, toXlsx([{ name: "Import report", columns, rows }]));
  return csvResponse(`${base}.csv`, toCsv(columns, rows));
});
