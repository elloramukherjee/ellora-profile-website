import type { Metadata } from "next";
import Link from "next/link";
import { List, SquareKanban } from "lucide-react";
import { FilterBar } from "@/components/crm/FilterBar";
import { LeadFormButton } from "@/components/crm/LeadForm";
import { PipelineBoard } from "@/components/crm/PipelineBoard";
import { LeadStatusBadge, PriorityBadge, SourceBadge, formatINR } from "@/components/crm/badges";
import { PageHeader, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { CRM_SERVICES, LEAD_SOURCES, LEAD_STATUSES, LEAD_STATUS_LABELS, OPEN_LEAD_STATUSES, PRIORITIES, PRIORITY_LABELS, SERVICE_LABELS, SOURCE_LABELS, label } from "@/lib/crm/constants";
import { filtersFrom } from "@/lib/crm/params";
import { plain } from "@/lib/crm/plain";
import { boardLeads, leadCode } from "@/services/crm/leadService";

export const metadata: Metadata = { title: "Pipeline" };
export const dynamic = "force-dynamic";

export default async function PipelinePage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await requireAdminPage();
  const view = searchParams.view === "list" ? "list" : "board";
  const leads = await boardLeads(filtersFrom(searchParams));
  const openValue = leads.filter((l) => (OPEN_LEAD_STATUSES as string[]).includes(l.status)).reduce((s, l) => s + (l.value || 0), 0);
  const keep = new URLSearchParams(Object.entries(searchParams).filter(([k, v]) => v && k !== "view") as [string, string][]);
  const viewHref = (v: string) => {
    const sp = new URLSearchParams(keep);
    if (v === "list") sp.set("view", "list");
    return `?${sp}`;
  };

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Pipeline"
        description={
          <>
            Open pipeline: <span className="font-medium text-ink">{formatINR(openValue)}</span> estimated across{" "}
            {leads.filter((l) => (OPEN_LEAD_STATUSES as string[]).includes(l.status)).length} open leads. Won and lost leads from the last 90 days are shown.
          </>
        }
        actions={
          <>
            <div className="flex rounded-md border border-line p-0.5" role="group" aria-label="View">
              {[
                { v: "board", label: "Board", icon: SquareKanban },
                { v: "list", label: "List", icon: List },
              ].map(({ v, label: l, icon: Icon }) => (
                <Link
                  key={v}
                  href={viewHref(v)}
                  aria-current={view === v ? "page" : undefined}
                  className={`flex h-9 items-center gap-1.5 rounded px-3 text-[13px] ${view === v ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
                >
                  <Icon size={15} aria-hidden="true" /> {l}
                </Link>
              ))}
            </div>
            <LeadFormButton />
          </>
        }
      />
      <FilterBar
        searchPlaceholder="Search leads"
        dates={false}
        selects={[
          { name: "priority", label: "Priority", options: PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })) },
          { name: "source", label: "Source", options: LEAD_SOURCES.map((s) => ({ value: s, label: SOURCE_LABELS[s] })) },
          { name: "service", label: "Service", options: CRM_SERVICES.map((s) => ({ value: s, label: SERVICE_LABELS[s] })) },
        ]}
      />

      {view === "board" ? (
        <PipelineBoard key={JSON.stringify(searchParams)} initial={plain(leads)} />
      ) : (
        <div className="flex flex-col gap-6">
          {LEAD_STATUSES.map((s) => {
            const rows = leads.filter((l) => l.status === s);
            return (
              <Panel
                key={s}
                title={
                  <span className="flex items-center gap-2">
                    <LeadStatusBadge status={s} /> {rows.length} · {formatINR(rows.reduce((t, l) => t + (l.value || 0), 0))}
                  </span>
                }
                bodyClassName=""
              >
                {rows.length === 0 ? (
                  <p className="px-5 py-4 text-[13px] text-muted">No leads in {LEAD_STATUS_LABELS[s]}.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-[14px]">
                      <caption className="sr-only">{LEAD_STATUS_LABELS[s]} leads</caption>
                      <tbody className="divide-y divide-line">
                        {rows.map((l) => (
                          <tr key={l._id.toString()} className="hover:bg-ivory/60">
                            <td className="px-5 py-3">
                              <Link href={`/admin/crm/leads/${l._id}`} className="font-medium text-ink hover:text-accent-dark hover:underline">
                                {l.name || l.title}
                              </Link>
                              <p className="text-[12px] text-muted">
                                {leadCode(l.number)}
                                {l.company ? ` · ${l.company}` : ""}
                              </p>
                            </td>
                            <td className="px-5 py-3 text-[13px] text-muted">{label(SERVICE_LABELS, l.service)}</td>
                            <td className="px-5 py-3">
                              <SourceBadge source={l.source} />
                            </td>
                            <td className="px-5 py-3">
                              <PriorityBadge priority={l.priority} />
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums">{formatINR(l.value)}</td>
                            <td className="whitespace-nowrap px-5 py-3 text-muted">{l.nextFollowUp ? formatDate(l.nextFollowUp) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
}
