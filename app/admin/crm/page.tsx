import type { Metadata } from "next";
import { CircleCheck, CircleDot } from "lucide-react";
import { PageHeader, Panel } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { setupStatus } from "@/lib/crm/setup-status";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function Step({ done, title, children }: { done: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3.5">
      {done ? (
        <CircleCheck size={20} className="mt-0.5 shrink-0 text-emerald-700" aria-label="Done" />
      ) : (
        <CircleDot size={20} className="mt-0.5 shrink-0 text-accent" aria-label="Not done yet" />
      )}
      <div>
        <p className="text-[14px] font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  );
}

export default async function DashboardPage() {
  const session = await requireAdminPage();
  const s = setupStatus();
  const name = session.email.split("@")[0];

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${name.charAt(0).toUpperCase()}${name.slice(1)}.`}
        description="Your CRM is being set up in stages. This page lists what is connected so far."
      />
      <Panel title="Setup checklist" bodyClassName="px-5">
        <ul className="divide-y divide-line">
          <Step done={s.admin} title="Secure admin login">
            Your account, password hash and session secret are configured on the server.
          </Step>
          <Step done={s.encryptionKey} title="Encryption key for connected accounts">
            Used to encrypt Gmail and WhatsApp access tokens before they are stored.
          </Step>
          <Step done={s.gmailSend} title="Booking emails (Gmail sending)">
            Website bookings already send you a notification and the visitor a confirmation.
          </Step>
          <Step done={s.gemini} title="AI sorting with Google Gemini">
            Add a <code className="text-[12px]">GEMINI_API_KEY</code> to sort Gmail and WhatsApp messages. Until then,
            you sort them by hand.
          </Step>
        </ul>
      </Panel>
    </>
  );
}
