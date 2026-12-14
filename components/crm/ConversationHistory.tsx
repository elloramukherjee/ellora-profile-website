import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { EmptyState, Panel } from "./ui";

/**
 * Email / WhatsApp history for one contact.
 * Filled in by the Gmail and WhatsApp integrations; until one is connected it says so.
 */
export async function ConversationHistory({ channel }: { contactId: string; channel: "gmail" | "whatsapp" }) {
  const isMail = channel === "gmail";
  return (
    <Panel title={isMail ? "Email history" : "WhatsApp messages"}>
      <EmptyState
        icon={isMail ? <Mail size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
        title={isMail ? "Gmail is not connected" : "WhatsApp is not connected"}
        action={
          <Link href="/admin/crm/settings" className="text-[14px] text-accent-dark underline underline-offset-4">
            Go to Settings
          </Link>
        }
      >
        {isMail
          ? "Once Gmail is connected, emails you import for this contact appear here."
          : "Once the WhatsApp Business Cloud API is connected, messages from this contact appear here."}
      </EmptyState>
    </Panel>
  );
}
