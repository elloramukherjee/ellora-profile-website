import type { Metadata } from "next";
import { Badge, PageHeader, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { connectToDatabase } from "@/lib/mongodb";
import { AuditLog } from "@/models/crm/AuditLog";
import { BackfillBookingsButton, CrmSettingsForm } from "@/components/crm/SettingsForms";
import { getCrmSettings } from "@/services/crm/contactService";
import { bookingsNotInCrm } from "@/services/crm/websiteIntake";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const ACTION_LABELS: Record<string, string> = {
  "login.success": "Signed in",
  "login.failed": "Failed sign-in",
  "login.blocked": "Sign-in blocked (too many attempts)",
  logout: "Signed out",
  "contact.deleted": "Contact deleted",
  "lead.deleted": "Lead deleted",
  "contacts.exported": "Contacts exported",
  "leads.exported": "Leads exported",
  "settings.updated": "Settings changed",
  "bookings.backfilled": "Website bookings added to CRM",
};

export default async function SettingsPage() {
  const session = await requireAdminPage();
  await connectToDatabase();
  const [events, settings, pendingBookings] = await Promise.all([
    AuditLog.find().sort({ createdAt: -1 }).limit(15).lean(),
    getCrmSettings(),
    bookingsNotInCrm(),
  ]);

  return (
    <>
      <PageHeader eyebrow="System" title="Settings" description="Your account, security and connected services." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Account">
          <dl className="grid grid-cols-[140px_1fr] gap-y-3 text-[14px]">
            <dt className="text-muted">Email</dt>
            <dd className="break-all text-ink">{session.email}</dd>
            <dt className="text-muted">Role</dt>
            <dd>
              <Badge tone="bronze">Administrator</Badge>
            </dd>
            <dt className="text-muted">Session ends</dt>
            <dd className="text-ink">{formatDate(session.expiresAt, true)}</dd>
          </dl>
          <p className="mt-5 text-[13px] leading-relaxed text-muted">
            To change your password, run <code className="text-[12px] text-ink">npm run crm:setup</code> on your computer and
            update <code className="text-[12px] text-ink">CRM_ADMIN_PASSWORD_HASH</code> on the server.
          </p>
        </Panel>

        <Panel title="Security">
          <ul className="flex flex-col gap-2.5 text-[14px] leading-relaxed text-ink">
            <li>Passwords are stored only as a scrypt hash.</li>
            <li>Sessions use HTTP-only, SameSite cookies and expire automatically.</li>
            <li>Every change is checked against a per-session CSRF token.</li>
            <li>Sign-in is locked for 15 minutes after 5 failed attempts.</li>
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Duplicates and follow-ups">
          <CrmSettingsForm initial={settings} />
        </Panel>
        <Panel title="Website bookings">
          <BackfillBookingsButton pending={pendingBookings} />
        </Panel>
      </div>

      <Panel title="Recent security activity" className="mt-6" bodyClassName="">
        {events.length === 0 ? (
          <p className="px-5 py-6 text-[14px] text-muted">No activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-line text-[12px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">When</th>
                  <th scope="col" className="px-5 py-3 font-medium">Event</th>
                  <th scope="col" className="px-5 py-3 font-medium">Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map((e) => (
                  <tr key={e._id.toString()}>
                    <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(e.createdAt, true)}</td>
                    <td className="px-5 py-3">
                      {e.outcome === "failure" ? (
                        <Badge tone="red">{ACTION_LABELS[e.action] ?? e.action}</Badge>
                      ) : (
                        <span className="text-ink">{ACTION_LABELS[e.action] ?? e.action}</span>
                      )}
                    </td>
                    <td className="break-all px-5 py-3 text-muted">{e.actor || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
