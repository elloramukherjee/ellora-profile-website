import type { Metadata } from "next";
import Link from "next/link";
import { Download, SquareKanban, Target } from "lucide-react";
import { FilterBar, Pagination } from "@/components/crm/FilterBar";
import { LeadFormButton } from "@/components/crm/LeadForm";
import { LeadStatusBadge, PriorityBadge, SourceBadge, formatINR } from "@/components/crm/badges";
import { EmptyState, PageHeader, Panel, btn, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import {
  CRM_SERVICES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  SERVICE_LABELS,
  SOURCE_LABELS,
  label,
} from "@/lib/crm/constants";
import { filtersFrom } from "@/lib/crm/params";
import { leadCode, listLeads } from "@/services/crm/leadService";
import { istDayRange } from "@/services/crm/taskService";

export const metadata: Metadata = { title: "Leads" };
export const dynamic = "force-dynamic";

export default async function LeadsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await requireAdminPage();
  const { items, total, page, pages } = await listLeads(filtersFrom(searchParams));
  const exportQs = new URLSearchParams(Object.entries(searchParams).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const filtered = Object.keys(searchParams).some((k) => k !== "page" && searchParams[k]);
  const { end } = istDayRange();

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Leads"
        description="Every opportunity, its value, stage and next step."
        actions={
          <>
            <Link href="/admin/crm/pipeline" className={btn("secondary")}>
              <SquareKanban size={16} aria-hidden="true" /> Pipeline board
            </Link>
            <a href={`/api/admin/leads/export${exportQs ? `?${exportQs}` : ""}`} className={btn("secondary")}>
              <Download size={16} aria-hidden="true" /> Export CSV
            </a>
            <LeadFormButton />
          </>
        }
      />
      <FilterBar
        searchPlaceholder="Search lead ID (L-0001), name, company or email"
        selects={[
          { name: "status", label: "Status", options: [{ value: "open", label: "All open" }, ...LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABELS[s] }))] },
          { name: "priority", label: "Priority", options: PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })) },
          { name: "source", label: "Source", options: LEAD_SOURCES.map((s) => ({ value: s, label: SOURCE_LABELS[s] })) },
          { name: "service", label: "Service", options: CRM_SERVICES.map((s) => ({ value: s, label: SERVICE_LABELS[s] })) },
        ]}
        sorts={[
          { value: "newest", label: "Newest" },
          { value: "followup", label: "Next follow-up" },
          { value: "value", label: "Highest value" },
          { value: "updated", label: "Recently updated" },
        ]}
      />
      <Panel bodyClassName="">
        {items.length === 0 ? (
          <EmptyState icon={<Target size={22} aria-hidden="true" />} title={filtered ? "No leads match" : "No leads yet"}>
            {filtered ? "Try a different search or clear the filters." : "Leads are created from website enquiries, imported emails and WhatsApp messages, or by you."}
          </EmptyState>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-[14px]">
                <thead className="border-b border-line text-[12px] uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium">Lead</th>
                    <th scope="col" className="px-5 py-3 font-medium">Service</th>
                    <th scope="col" className="px-5 py-3 font-medium">Source</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Est. value</th>
                    <th scope="col" className="px-5 py-3 font-medium">Priority</th>
                    <th scope="col" className="px-5 py-3 font-medium">Status</th>
                    <th scope="col" className="px-5 py-3 font-medium">Next follow-up</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((l) => {
                    const overdue = l.nextFollowUp && l.nextFollowUp < new Date() && !["won", "lost"].includes(l.status);
                    return (
                      <tr key={l._id.toString()} className="transition-colors hover:bg-ivory/60">
                        <td className="px-5 py-3">
                          <Link href={`/admin/crm/leads/${l._id}`} className="font-medium text-ink underline-offset-4 hover:text-accent-dark hover:underline">
                            {l.title}
                          </Link>
                          <p className="text-[12px] text-muted">
                            {leadCode(l.number)} · {[l.name, l.company].filter(Boolean).join(", ")}
                          </p>
                        </td>
                        <td className="px-5 py-3 text-[13px] text-muted">{label(SERVICE_LABELS, l.service)}</td>
                        <td className="px-5 py-3">
                          <SourceBadge source={l.source} />
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-ink">{formatINR(l.value)}</td>
                        <td className="px-5 py-3">
                          <PriorityBadge priority={l.priority} />
                        </td>
                        <td className="px-5 py-3">
                          <LeadStatusBadge status={l.status} />
                        </td>
                        <td className={`whitespace-nowrap px-5 py-3 ${overdue ? "font-medium text-red-800" : l.nextFollowUp && l.nextFollowUp <= end ? "text-accent-dark" : "text-muted"}`}>
                          {l.nextFollowUp ? formatDate(l.nextFollowUp) : "—"}
                          {overdue ? " · overdue" : ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line">
              <Pagination page={page} pages={pages} total={total} params={searchParams} noun="lead" />
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
