import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { csvResponse, toCsv } from "@/lib/crm/csv";
import { ipHash } from "@/lib/crm/http";
import { resolveRange } from "@/lib/crm/range";
import { getReports } from "@/services/crm/dashboardService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pct = (v: number | null) => (v === null ? "" : `${Math.round(v * 1000) / 10}%`);

/** All reports for the chosen range in one CSV: Report, Group, Leads, Value / Rate. */
export const GET = adminRoute(async (req, { session }) => {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const range = resolveRange(sp);
  const r = await getReports({ from: range.from, to: range.to });
  const rows: Record<string, unknown>[] = [];
  const add = (report: string, group: string, leads: number | string, value: number | string = "", note = "") => rows.push({ report, group, leads, value, note });

  r.breakdowns.bySource.forEach((x) => add("Leads by source", x.label, x.count, x.value, "value = estimated"));
  r.breakdowns.byService.forEach((x) => add("Leads by service", x.label, x.count, x.value, "value = estimated"));
  r.monthly.forEach((x) => add("Monthly lead growth", x.key, x.count));
  add("Lead conversion rate", "All leads", r.totalLeads, pct(r.conversionRate), "won ÷ all leads created");
  add("Lead conversion rate", "Win rate", r.won.count + r.lost.count, pct(r.winRate), "won ÷ (won + lost)");
  r.conversionBySource.forEach((x) => add("Conversion by source", x.label, x.total, pct(x.rate), `${x.won} won, ${x.lost} lost`));
  add("Won vs lost", "Won", r.won.count, r.won.value, "value = estimated");
  add("Won vs lost", "Lost", r.lost.count, r.lost.value, "value = estimated");
  add("Follow-up performance", "Due in range", r.followUps.total);
  add("Follow-up performance", "Done on time", r.followUps.onTime);
  add("Follow-up performance", "Done late", r.followUps.late);
  add("Follow-up performance", "Overdue (still open)", r.followUps.overdue);
  add("Follow-up performance", "Not yet due", r.followUps.pending);
  add("Pipeline value", "Open pipeline (estimated)", r.pipeline.openCount, r.pipeline.openValue, "estimate, not revenue");
  add("Pipeline value", "Won (estimated value)", r.won.count, r.pipeline.wonValue, "estimated value of won leads; actual revenue is not tracked");

  await audit({ action: "reports.exported", actor: session.email, detail: range.key, ipHash: ipHash(req) });
  const cols = [
    { key: "report", label: "Report" },
    { key: "group", label: "Group" },
    { key: "leads", label: "Leads / count" },
    { key: "value", label: "Value (INR) or rate" },
    { key: "note", label: "Note" },
  ];
  return csvResponse(`ellora-crm-reports-${range.key}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(cols, rows));
});
