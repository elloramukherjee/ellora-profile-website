import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { BarList, ColumnChart, KpiTile, WonLostBar } from "@/components/crm/charts";
import { formatINR } from "@/components/crm/badges";
import { CrmButton, PageHeader, Panel, btn, inputClass } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { RANGE_PRESETS, resolveRange } from "@/lib/crm/range";
import { getReports } from "@/services/crm/dashboardService";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

export default async function ReportsPage({ searchParams }: { searchParams: { range?: string; from?: string; to?: string } }) {
  await requireAdminPage();
  const range = resolveRange(searchParams);
  const r = await getReports({ from: range.from, to: range.to });
  const qs = new URLSearchParams(Object.entries(searchParams).filter(([, v]) => v) as [string, string][]).toString();
  const f = r.followUps;
  const done = f.onTime + f.late;

  return (
    <>
      <PageHeader
        eyebrow="Data"
        title="Reports"
        description="Counted from your CRM records for the selected period (by the date each lead was created)."
        actions={
          <a href={`/api/admin/reports/export${qs ? `?${qs}` : ""}`} className={btn("secondary")}>
            <Download size={16} aria-hidden="true" /> Export CSV
          </a>
        }
      />

      <div className="mb-6 flex flex-col gap-3 rounded-lg border border-line bg-ivory/60 p-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Period" className="flex flex-wrap gap-1">
          {RANGE_PRESETS.map((p) => (
            <Link
              key={p.value}
              href={`?range=${p.value}`}
              aria-current={range.key === p.value ? "page" : undefined}
              className={`rounded-md px-3 py-2 text-[13px] ${range.key === p.value ? "bg-ink text-white" : "text-muted hover:bg-white hover:text-ink"}`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <form method="get" className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <label className="flex items-center gap-1.5">
            From <input type="date" name="from" defaultValue={range.fromStr} required className={`${inputClass} w-auto`} />
          </label>
          <label className="flex items-center gap-1.5">
            To <input type="date" name="to" defaultValue={range.toStr} required className={`${inputClass} w-auto`} />
          </label>
          <CrmButton type="submit" variant="secondary" size="sm">
            Apply
          </CrmButton>
        </form>
      </div>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile label="Leads created" value={r.totalLeads} />
        <KpiTile label="Conversion rate" value={pct(r.conversionRate)} note="Won ÷ all leads in period" />
        <KpiTile label="Win rate" value={pct(r.winRate)} note="Won ÷ (won + lost)" />
        <KpiTile label="Open pipeline" value={formatINR(r.pipeline.openValue)} note={`Estimated · ${r.pipeline.openCount} open leads`} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
        <Panel title="Monthly lead growth" className="xl:col-span-2">
          <ColumnChart data={r.monthly} caption="Leads created per month in the selected period" />
        </Panel>
        <Panel title="Won vs lost">
          <WonLostBar won={r.won.count} lost={r.lost.count} wonValue={r.won.value} lostValue={r.lost.value} />
          <div className="mt-6 rounded-md bg-ivory px-4 py-3 text-[13px] leading-relaxed text-ink">
            <p>
              <span className="font-medium">Won, estimated value:</span> {formatINR(r.pipeline.wonValue)}
            </p>
            <p className="mt-1 text-muted">
              This is the estimated value you entered on won leads. Actual revenue (invoices and payments) is not tracked in the CRM.
            </p>
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel title="Leads by source">
          <BarList items={r.breakdowns.bySource} caption="Leads by source in the selected period" showValue empty="No leads in this period." />
        </Panel>
        <Panel title="Leads by service">
          <BarList items={r.breakdowns.byService} caption="Leads by service in the selected period" showValue empty="No leads in this period." />
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel title="Conversion by source" bodyClassName="">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <caption className="sr-only">Conversion rate by lead source</caption>
              <thead className="border-b border-line text-[12px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Source</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Leads</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Won</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Lost</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Conversion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {r.conversionBySource.map((x) => (
                  <tr key={x.key}>
                    <th scope="row" className="px-5 py-2.5 font-normal text-ink">{x.label}</th>
                    <td className="px-5 py-2.5 text-right">{x.total}</td>
                    <td className="px-5 py-2.5 text-right">{x.won}</td>
                    <td className="px-5 py-2.5 text-right">{x.lost}</td>
                    <td className="px-5 py-2.5 text-right font-medium">{pct(x.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Follow-up performance" action={<span className="text-[12px] text-muted">Follow-ups due in period</span>}>
          {f.total === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">No follow-ups were due in this period.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Done on time", f.onTime],
                  ["Done late", f.late],
                  ["Overdue", f.overdue],
                  ["Not yet due", f.pending],
                ].map(([l, v]) => (
                  <div key={l as string}>
                    <dt className="text-[12px] text-muted">{l}</dt>
                    <dd className={`font-sans text-[28px] font-light leading-tight tracking-tight tabular-nums ${l === "Overdue" && Number(v) > 0 ? "text-red-800" : "text-ink"}`}>{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-[13px] text-muted">
                On-time rate: <span className="font-medium text-ink">{done ? `${Math.round((f.onTime / done) * 100)}%` : "—"}</span> of completed follow-ups.
              </p>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
