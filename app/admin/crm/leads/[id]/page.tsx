import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DeleteButton } from "@/components/crm/DeleteButton";
import { LeadFormButton } from "@/components/crm/LeadForm";
import { LeadStatusControl } from "@/components/crm/LeadStatusControl";
import { NoteComposer } from "@/components/crm/NoteComposer";
import { TaskFormButton, TaskItem } from "@/components/crm/Tasks";
import { Timeline } from "@/components/crm/Timeline";
import { LeadStatusBadge, PriorityBadge, SourceBadge, formatINR } from "@/components/crm/badges";
import { Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { SERVICE_LABELS, label } from "@/lib/crm/constants";
import { plain } from "@/lib/crm/plain";
import { getCrmSettings } from "@/services/crm/contactService";
import { getLeadDetail, leadCode } from "@/services/crm/leadService";
import { discoveryCallForLead } from "@/services/crm/discoveryCallService";
import { DiscoveryCallStatus } from "@/components/crm/DiscoveryCallStatus";
import { istDayRange } from "@/services/crm/taskService";

export const metadata: Metadata = { title: "Lead" };
export const dynamic = "force-dynamic";

/** yyyy-mm-dd in India time, for the date input. */
function isoDay(d: Date | null | undefined) {
  if (!d) return "";
  return new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export default async function LeadPage({ params }: { params: { id: string } }) {
  await requireAdminPage();
  const detail = await getLeadDetail(params.id);
  if (!detail) notFound();
  const { lead, contact, tasks, activities } = detail;
  const [settings, call] = await Promise.all([getCrmSettings(), discoveryCallForLead(params.id)]);
  const { start } = istDayRange();

  const facts: [string, React.ReactNode][] = [
    ["Lead ID", leadCode(lead.number)],
    ["Contact", contact ? <Link href={`/admin/crm/contacts/${contact._id}`} className="text-accent-dark underline-offset-4 hover:underline">{contact.name}</Link> : "—"],
    ["Company", lead.company || "—"],
    ["Email", lead.email ? <a href={`mailto:${lead.email}`} className="hover:underline">{lead.email}</a> : "—"],
    ["Phone", lead.phone || "—"],
    ["Interested service", label(SERVICE_LABELS, lead.service)],
    ["Lead source", <SourceBadge key="s" source={lead.source} />],
    ["Estimated budget", lead.budget || "—"],
    ["Estimated value", formatINR(lead.value)],
    ["Priority", <PriorityBadge key="p" priority={lead.priority} />],
    ["Assigned to", lead.assignedTo || "—"],
    ["Next follow-up", lead.nextFollowUp ? formatDate(lead.nextFollowUp, true) : "—"],
    ["Created", formatDate(lead.createdAt, true)],
    ...(lead.status === "won" ? [["Won on", formatDate(lead.wonAt, true)] as [string, React.ReactNode]] : []),
    ...(lead.status === "lost" ? [["Lost on", `${formatDate(lead.lostAt, true)}${lead.lostReason ? ` · ${lead.lostReason}` : ""}`] as [string, React.ReactNode]] : []),
  ];

  return (
    <>
      <Link href="/admin/crm/leads" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden="true" /> Leads
      </Link>
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-medium text-muted">{leadCode(lead.number)}</span>
            <LeadStatusBadge status={lead.status} />
          </div>
          <h1 className="mt-3 text-[34px] leading-tight sm:text-[40px]">{lead.title}</h1>
          <p className="mt-1 text-[15px] text-muted">{[lead.name, lead.company].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <TaskFormButton leadId={lead._id.toString()} defaultTitle={`Follow up: ${lead.title}`} defaultReminder={settings.defaultReminderMinutes} variant="secondary" />
          <LeadFormButton
            lead={{
              _id: lead._id.toString(),
              title: lead.title,
              service: lead.service,
              source: lead.source,
              budget: lead.budget,
              value: lead.value || "",
              priority: lead.priority,
              status: lead.status,
              nextFollowUp: isoDay(lead.nextFollowUp),
              notes: lead.notes,
              lostReason: lead.lostReason,
            }}
          />
          <DeleteButton
            endpoint={`/api/admin/leads/${lead._id}`}
            redirectTo="/admin/crm/leads"
            title={`Delete ${leadCode(lead.number)}?`}
            message="This permanently deletes the lead and its follow-ups. The contact and their timeline stay. This cannot be undone."
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="flex flex-col gap-6">
          <Panel title="Stage">
            <LeadStatusControl id={lead._id.toString()} status={lead.status} />
          </Panel>
          <Panel title="Lead details" bodyClassName="px-5 py-2">
            <dl className="divide-y divide-line">
              {facts.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
                  <dt className="shrink-0 text-muted">{k}</dt>
                  <dd className="min-w-0 break-words text-right text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          {call && (
            <Panel title="Discovery call" action={<Link href="/admin/crm/discovery-calls" className="text-[12px] text-muted hover:text-ink hover:underline">All calls</Link>} bodyClassName="px-5 py-2">
              <dl className="divide-y divide-line text-[14px]">
                {(
                  [
                    ["Requested", `${call.preferredDate} at ${call.preferredTime}${call.timezone ? ` (${call.timezone})` : ""}`],
                    ["Budget", call.budget || "—"],
                    ["Submitted", formatDate((call as { createdAt?: Date }).createdAt, true)],
                  ] as [string, string][]
                ).map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-muted">{k}</dt>
                    <dd className="min-w-0 break-words text-right text-ink">{v}</dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-muted">Status</dt>
                  <dd>
                    <DiscoveryCallStatus id={String(call._id)} status={call.status} label="Discovery call status" />
                  </dd>
                </div>
              </dl>
            </Panel>
          )}
          {lead.notes && (
            <Panel title="Requirements / notes">
              <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink">{lead.notes}</p>
            </Panel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Follow-ups" bodyClassName="">
            {tasks.length === 0 ? (
              <p className="px-5 py-6 text-[14px] text-muted">No follow-ups for this lead.</p>
            ) : (
              <ul className="divide-y divide-line">
                {plain(tasks).map((t: Parameters<typeof TaskItem>[0]["task"]) => (
                  <TaskItem key={t._id} task={t} showContact={false} overdue={t.status === "open" && new Date(t.dueAt) < start} />
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Add a note">
            <NoteComposer endpoint={`/api/admin/leads/${lead._id}/notes`} />
          </Panel>
          <Panel title="Lead history">
            <Timeline items={plain(activities)} />
          </Panel>
        </div>
      </div>
    </>
  );
}
