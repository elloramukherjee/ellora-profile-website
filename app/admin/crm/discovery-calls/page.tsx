import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Mail, Phone, PhoneCall } from "lucide-react";
import { DeleteButton } from "@/components/crm/DeleteButton";
import { DiscoveryCallStatus } from "@/components/crm/DiscoveryCallStatus";
import { FilterBar, Pagination } from "@/components/crm/FilterBar";
import { LeadStatusBadge } from "@/components/crm/badges";
import { Alert, EmptyState, PageHeader, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { CRM_SERVICES, SERVICE_LABELS, label } from "@/lib/crm/constants";
import { leadCode } from "@/services/crm/leadService";
import { listDiscoveryCalls, syncBookingsToCrm } from "@/services/crm/discoveryCallService";

export const metadata: Metadata = { title: "Discovery calls" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  Confirmed: "bg-sky-50 text-sky-800 border-sky-200",
  Completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Cancelled: "bg-ivory text-muted border-line",
};

function niceDate(day: string) {
  const d = new Date(`${day}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export default async function DiscoveryCallsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await requireAdminPage();
  const synced = await syncBookingsToCrm();
  const { items, total, page, pages, counts } = await listDiscoveryCalls({
    q: searchParams.q,
    status: searchParams.status,
    service: searchParams.service,
    when: searchParams.when,
    page: Number(searchParams.page) || 1,
  });
  const filtered = ["q", "status", "service", "when"].some((k) => searchParams[k]);

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Discovery calls"
        description="Every discovery call request from your website's booking form, read live from MongoDB. Each one is linked to a contact and a lead."
      />

      {synced.done > 0 && (
        <div className="mb-6">
          <Alert tone="green">
            {synced.done} earlier booking{synced.done === 1 ? " was" : "s were"} added to the CRM as contacts and leads.
          </Alert>
        </div>
      )}

      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["Pending", "Confirmed", "Completed", "Cancelled"] as const).map((s) => (
          <Link
            key={s}
            href={`?status=${s}`}
            aria-current={searchParams.status === s ? "page" : undefined}
            className={`rounded-lg border bg-white px-4 py-3 transition-colors hover:border-accent-light ${searchParams.status === s ? "border-accent" : "border-line"}`}
          >
            <dt className="text-[12px] text-muted">{s}</dt>
            <dd className="mt-1 text-[26px] font-light leading-none tabular-nums text-ink">{counts[s]}</dd>
          </Link>
        ))}
      </dl>

      <FilterBar
        searchPlaceholder="Search name, email, company, phone or project"
        dates={false}
        selects={[
          { name: "when", label: "When", options: [{ value: "upcoming", label: "Upcoming calls" }, { value: "past", label: "Past calls" }] },
          { name: "status", label: "Status", options: ["Pending", "Confirmed", "Completed", "Cancelled"].map((s) => ({ value: s, label: s })) },
          { name: "service", label: "Service", options: CRM_SERVICES.map((s) => ({ value: s, label: SERVICE_LABELS[s] })) },
        ]}
      />

      {items.length === 0 ? (
        <Panel>
          <EmptyState icon={<PhoneCall size={22} aria-hidden="true" />} title={filtered ? "No discovery calls match" : "No discovery calls yet"}>
            {filtered ? "Try a different search or clear the filters." : "When someone books a call on your website, it appears here and in Contacts and Leads."}
          </EmptyState>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((b) => {
            const id = String(b._id);
            return (
              <li key={id} className="rounded-lg border border-line bg-white">
                <div className="flex flex-col gap-4 border-b border-line px-5 py-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-sans text-[16px] font-semibold text-ink">{b.name}</h2>
                      {b.company && <span className="text-[14px] text-muted">· {b.company}</span>}
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${STATUS_TONE[b.status] ?? STATUS_TONE.Pending}`}>{b.status}</span>
                    </div>
                    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock size={15} className="text-accent-dark" aria-hidden="true" />
                        {niceDate(b.preferredDate)} at {b.preferredTime}
                        {b.timezone ? <span className="text-muted">({b.timezone})</span> : null}
                      </span>
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                      <a href={`mailto:${b.email}`} className="inline-flex items-center gap-1.5 hover:text-ink hover:underline">
                        <Mail size={13} aria-hidden="true" /> {b.email}
                      </a>
                      {b.phone && (
                        <a href={`tel:${b.phone}`} className="inline-flex items-center gap-1.5 hover:text-ink hover:underline">
                          <Phone size={13} aria-hidden="true" /> {b.phone}
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <DiscoveryCallStatus id={id} status={b.status} label={`Status of the call with ${b.name}`} />
                    <DeleteButton
                      endpoint={`/api/admin/discovery-calls/${id}`}
                      title={`Delete ${b.name}'s discovery call request?`}
                      message="This permanently deletes the booking record from MongoDB. The contact, the lead and their timeline stay in the CRM. This cannot be undone."
                    />
                  </div>
                </div>
                <div className="grid gap-4 px-5 py-4 text-[14px] md:grid-cols-[1fr_260px]">
                  <div>
                    <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">Project description</p>
                    <p className="mt-1.5 whitespace-pre-line leading-relaxed text-ink">{b.projectDescription}</p>
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 self-start text-[13px]">
                    <dt className="text-muted">Service</dt>
                    <dd className="text-ink">{label(SERVICE_LABELS, b.service)}</dd>
                    <dt className="text-muted">Budget</dt>
                    <dd className="text-ink">{b.budget || "—"}</dd>
                    <dt className="text-muted">Submitted</dt>
                    <dd className="text-ink">{formatDate((b as { createdAt?: Date }).createdAt, true)}</dd>
                    <dt className="text-muted">CRM</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      {b.lead ? (
                        <>
                          <Link href={`/admin/crm/leads/${b.lead._id}`} className="text-accent-dark underline-offset-4 hover:underline">
                            {leadCode(b.lead.number)}
                          </Link>
                          <LeadStatusBadge status={b.lead.status} />
                        </>
                      ) : (
                        <span className="text-muted">{b.crmLeadId ? "Lead deleted" : "Not linked yet"}</span>
                      )}
                      {b.contactExists && (
                        <Link href={`/admin/crm/contacts/${b.crmContactId}`} className="text-accent-dark underline-offset-4 hover:underline">
                          Contact
                        </Link>
                      )}
                    </dd>
                  </dl>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {total > 0 && (
        <div className="mt-4 rounded-lg border border-line bg-white">
          <Pagination page={page} pages={pages} total={total} params={searchParams} noun="discovery call" />
        </div>
      )}
    </>
  );
}
