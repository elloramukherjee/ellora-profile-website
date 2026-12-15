import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarClock, CircleCheck, CircleDot, Globe, Mail, MessageCircle } from "lucide-react";
import { BarList, ColumnChart, KpiTile, WonLostBar } from "@/components/crm/charts";
import { LeadStatusBadge, SourceBadge, formatINR } from "@/components/crm/badges";
import { PageHeader, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { setupStatus } from "@/lib/crm/setup-status";
import { plain } from "@/lib/crm/plain";
import { getDashboard } from "@/services/crm/dashboardService";
import { syncBookingsToCrm } from "@/services/crm/discoveryCallService";
import { gmailStatus } from "@/services/crm/gmailService";
import { leadCode } from "@/services/crm/leadService";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

function Feed({ title, icon, items, empty, more }: { title: string; icon: React.ReactNode; items: React.ReactNode[]; empty: React.ReactNode; more?: { href: string; label: string } }) {
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <span className="text-accent-dark" aria-hidden="true">
            {icon}
          </span>
          {title}
        </span>
      }
      action={
        more && (
          <Link href={more.href} className="text-[12px] text-muted underline-offset-4 hover:text-ink hover:underline">
            {more.label}
          </Link>
        )
      }
      bodyClassName=""
    >
      {items.length ? <ul className="divide-y divide-line">{items}</ul> : <p className="px-5 py-5 text-[13px] text-muted">{empty}</p>}
    </Panel>
  );
}

function Row({ href, title, sub, right }: { href?: string; title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
  const inner = (
    <>
      <div className="min-w-0">
        <p className="truncate text-[14px] text-ink">{title}</p>
        {sub && <p className="truncate text-[12px] text-muted">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-ivory/60">
          {inner}
        </Link>
      ) : (
        <div className="flex items-center justify-between gap-3 px-5 py-3">{inner}</div>
      )}
    </li>
  );
}

export default async function DashboardPage() {
  await requireAdminPage();
  await syncBookingsToCrm(); // website bookings not yet in the CRM are added first
  const [d, s, gmail] = [await getDashboard(), setupStatus(), await gmailStatus()];
  const k = d.kpis;
  const r = plain(d.recent);

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title="Welcome back."
        description={
          k.totalContacts === 0
            ? "No contacts yet. Website enquiries arrive here automatically; you can also add, import or capture them from Gmail and WhatsApp."
            : `${k.leads30} new lead${k.leads30 === 1 ? "" : "s"} in the last 30 days · ${formatINR(d.conversion.openValue)} estimated in the open pipeline.`
        }
      />

      {(k.reminders > 0 || k.overdueTasks > 0) && (
        <Link href="/admin/crm/tasks" className="mb-6 flex items-center gap-3 rounded-lg border border-accent-light bg-[#F8F4EE] px-5 py-3.5 text-[14px] text-ink hover:border-accent">
          <Bell size={18} className="shrink-0 text-accent-dark" aria-hidden="true" />
          <span>
            {k.overdueTasks > 0 && (
              <>
                <span className="font-medium text-red-800">{k.overdueTasks} overdue</span> follow-up{k.overdueTasks === 1 ? "" : "s"}
                {k.reminders > 0 ? " · " : ""}
              </>
            )}
            {k.reminders > 0 && `${k.reminders} reminder${k.reminders === 1 ? "" : "s"} due`}. Open follow-ups →
          </span>
        </Link>
      )}

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <KpiTile label="Total contacts" value={k.totalContacts} note={`+${k.contacts30} in 30 days`} href="/admin/crm/contacts" />
        <KpiTile label="Total leads" value={k.totalLeads} note={`+${k.leads30} in 30 days`} href="/admin/crm/leads" />
        <KpiTile label="New leads" value={k.newLeads} note="Not yet contacted" href="/admin/crm/leads?status=new" />
        <KpiTile label="Qualified" value={k.qualifiedLeads} href="/admin/crm/leads?status=qualified" />
        <KpiTile label="Follow-ups due" value={k.followUpsDue} note="Today or earlier" tone={k.overdueTasks ? "alert" : "default"} href="/admin/crm/tasks" />
        <KpiTile label="Customers" value={k.customers} note="Converted" href="/admin/crm/contacts?status=customer" />
        <KpiTile label="Lost leads" value={k.lostLeads} href="/admin/crm/leads?status=lost" />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
        <Panel title="Monthly lead acquisition" className="xl:col-span-2" action={<span className="text-[12px] text-muted">Last 12 months</span>}>
          <ColumnChart data={d.monthly} caption="New leads per month, last 12 months" />
        </Panel>
        <Panel title="Lead conversion">
          <dl className="mb-5 grid grid-cols-2 gap-4">
            <div>
              <dt className="text-[12px] text-muted">Win rate</dt>
              <dd className="font-sans text-[30px] font-light leading-tight tracking-tight tabular-nums text-ink">{pct(d.conversion.winRate)}</dd>
              <dd className="text-[11px] text-muted">of closed leads</dd>
            </div>
            <div>
              <dt className="text-[12px] text-muted">Lead → customer</dt>
              <dd className="font-sans text-[30px] font-light leading-tight tracking-tight tabular-nums text-ink">{pct(d.conversion.leadToCustomer)}</dd>
              <dd className="text-[11px] text-muted">of all leads</dd>
            </div>
          </dl>
          <WonLostBar won={d.conversion.won} lost={d.conversion.lost} />
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <Panel title="Leads by source">
          <BarList items={d.breakdowns.bySource} caption="Leads by source" />
        </Panel>
        <Panel title="Leads by service">
          <BarList items={d.breakdowns.byService} caption="Leads by service" />
        </Panel>
        <Panel title="Sales pipeline" action={<Link href="/admin/crm/pipeline" className="text-[12px] text-muted hover:text-ink hover:underline">Board →</Link>}>
          <BarList items={d.breakdowns.byStatus} caption="Leads by pipeline stage, with estimated value" showValue />
        </Panel>
      </div>

      <h2 className="mb-4 mt-10 font-sans text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">Recent activity</h2>
      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <Feed
          title="Upcoming follow-ups"
          icon={<CalendarClock size={16} />}
          more={{ href: "/admin/crm/tasks", label: "All" }}
          empty="Nothing scheduled."
          items={r.upcoming.map((t: { _id: string; title: string; dueAt: string; contactId?: { _id: string; name: string } }) => (
            <Row
              key={t._id}
              href={t.contactId ? `/admin/crm/contacts/${t.contactId._id}` : "/admin/crm/tasks"}
              title={t.title}
              sub={`${new Date(t.dueAt) < new Date() ? "Overdue · " : ""}${formatDate(t.dueAt, true)}${t.contactId ? ` · ${t.contactId.name}` : ""}`}
            />
          ))}
        />
        <Feed
          title="Website enquiries"
          icon={<Globe size={16} />}
          empty="No enquiries yet. Bookings from the contact form appear here."
          items={r.website.map((a: { _id: string; description: string; createdAt: string; contactId?: { _id: string; name: string; company?: string } }) => (
            <Row key={a._id} href={a.contactId ? `/admin/crm/contacts/${a.contactId._id}` : undefined} title={a.contactId?.name ?? "Deleted contact"} sub={`${formatDate(a.createdAt, true)} · ${a.description}`} />
          ))}
        />
        <Feed
          title="Recently updated leads"
          icon={<CircleDot size={16} />}
          more={{ href: "/admin/crm/leads?sort=updated", label: "All" }}
          empty="No leads yet."
          items={r.recentLeads.map((l: { _id: string; number: number; title: string; name: string; status: string; updatedAt: string }) => (
            <Row key={l._id} href={`/admin/crm/leads/${l._id}`} title={`${leadCode(l.number)} · ${l.name || l.title}`} sub={`Updated ${formatDate(l.updatedAt, true)}`} right={<LeadStatusBadge status={l.status} />} />
          ))}
        />
        <Feed
          title="Recently added contacts"
          icon={<CircleCheck size={16} />}
          more={{ href: "/admin/crm/contacts", label: "All" }}
          empty="No contacts yet."
          items={r.recentContacts.map((c: { _id: string; name: string; company?: string; source: string; createdAt: string }) => (
            <Row key={c._id} href={`/admin/crm/contacts/${c._id}`} title={c.name} sub={`${c.company ? `${c.company} · ` : ""}${formatDate(c.createdAt)}`} right={<SourceBadge source={c.source} />} />
          ))}
        />
        <Feed
          title="Latest Gmail imports"
          icon={<Mail size={16} />}
          more={gmail.connected ? { href: "/admin/crm/gmail", label: "Review" } : undefined}
          empty={gmail.connected ? "No emails added to the CRM yet." : <>Gmail is not connected. <Link className="underline" href="/admin/crm/gmail">Connect Gmail</Link></>}
          items={r.gmailImports.map((a: { _id: string; description: string; createdAt: string; contactId?: string }) => (
            <Row key={a._id} href={a.contactId ? `/admin/crm/contacts/${a.contactId}` : undefined} title={a.description} sub={formatDate(a.createdAt, true)} />
          ))}
        />
        <Feed
          title="Latest WhatsApp conversations"
          icon={<MessageCircle size={16} />}
          more={s.whatsappEnv ? { href: "/admin/crm/whatsapp", label: "Open" } : undefined}
          empty={s.whatsappEnv ? "No messages from contacts yet." : <>WhatsApp is not connected. <Link className="underline" href="/admin/crm/whatsapp">Set up</Link></>}
          items={r.whatsapp.map((a: { _id: string; description: string; createdAt: string; contactId?: { _id: string; name: string } }) => (
            <Row key={a._id} href={a.contactId ? `/admin/crm/contacts/${a.contactId._id}` : undefined} title={a.contactId?.name ?? "Unknown sender"} sub={`${formatDate(a.createdAt, true)} · ${a.description}`} />
          ))}
        />
      </div>
    </>
  );
}
