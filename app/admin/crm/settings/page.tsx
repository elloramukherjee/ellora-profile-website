import type { Metadata } from "next";
import { Badge, PageHeader, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { connectToDatabase } from "@/lib/mongodb";
import { AuditLog } from "@/models/crm/AuditLog";
import { BackfillBookingsButton, CrmSettingsForm } from "@/components/crm/SettingsForms";
import { getCrmSettings } from "@/services/crm/contactService";
import { bookingsNotInCrm } from "@/services/crm/websiteIntake";
import { setupStatus } from "@/lib/crm/setup-status";
import { gmailStatus } from "@/services/crm/gmailService";
import { CircleCheck, CircleDot } from "lucide-react";

function Check({ ok, title, children }: { ok: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      {ok ? (
        <CircleCheck size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-label="Connected" />
      ) : (
        <CircleDot size={18} className="mt-0.5 shrink-0 text-accent" aria-label="Not set up" />
      )}
      <div>
        <p className="text-[14px] font-medium text-ink">
          {title} <span className="font-normal text-muted">· {ok ? "Connected" : "Not connected"}</span>
        </p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  );
}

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
  "reports.exported": "Reports exported",
  "discovery_call.updated": "Discovery call status changed",
  "discovery_call.deleted": "Discovery call deleted",
  "import.uploaded": "Spreadsheet uploaded",
  "import.started": "Import started",
  "import.completed": "Import completed",
  "import.cancelled": "Import cancelled",
  "gmail.connected": "Gmail connected (read-only)",
  "gmail.connect_failed": "Gmail connection failed",
  "gmail.disconnected": "Gmail disconnected",
  "gmail.imported": "Email added to the CRM",
  "whatsapp.sent": "WhatsApp reply sent",
  "whatsapp.imported": "WhatsApp chat added to the CRM",
};

export default async function SettingsPage() {
  const session = await requireAdminPage();
  await connectToDatabase();
  const [events, settings, pendingBookings, gmail] = await Promise.all([
    AuditLog.find().sort({ createdAt: -1 }).limit(15).lean(),
    getCrmSettings(),
    bookingsNotInCrm(),
    gmailStatus(),
  ]);
  const status = setupStatus();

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

      <Panel title="Setup status" className="mt-6" bodyClassName="px-5">
        <ul className="divide-y divide-line">
          <Check ok={status.encryptionKey} title="Encryption key">Encrypts Gmail and WhatsApp access tokens before they are stored.</Check>
          <Check ok={status.gmailSend} title="Booking emails (Gmail sending)">Website bookings send you a notification and the visitor a confirmation.</Check>
          <Check ok={gmail.connected && gmail.healthy} title="Gmail inbox (read-only)">
            {gmail.connected ? (gmail.healthy ? `Connected as ${gmail.account}. ` : "Needs to be connected again. ") : "Not connected. "}
            Lets you review emails and add enquiries as contacts and leads.{" "}
            <a href="/admin/crm/gmail" className="text-accent-dark underline underline-offset-4">{gmail.connected ? "Open Gmail" : "Connect Gmail"}</a>
          </Check>
          <Check ok={status.whatsappEnv} title="WhatsApp Business Cloud API">
            {status.whatsappEnv ? "Receiving messages. " : "Not receiving yet. "}
            {status.whatsappSend ? "Replies can be sent (each one after your approval). " : "Replying is not set up. "}
            <a href="/admin/crm/whatsapp" className="text-accent-dark underline underline-offset-4">{status.whatsappEnv ? "Open WhatsApp" : "Setup steps"}</a>
          </Check>
          <Check ok={status.gemini} title="AI sorting (Google Gemini)">Suggests a category and pulls out lead details from emails and messages. Without it, you sort them by hand.</Check>
        </ul>
      </Panel>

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
