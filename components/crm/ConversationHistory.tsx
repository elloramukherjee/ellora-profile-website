import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Mail, MessageCircle } from "lucide-react";
import { gmailStatus } from "@/services/crm/gmailService";
import { messagesForContact } from "@/services/crm/messageService";
import { whatsappConfig } from "@/lib/crm/whatsapp";
import { EmptyState, Panel, formatDate } from "./ui";

/** Email / WhatsApp history for one contact, read from MongoDB. */
export async function ConversationHistory({ contactId, channel }: { contactId: string; channel: "gmail" | "whatsapp" }) {
  const isMail = channel === "gmail";
  const [messages, gmail] = await Promise.all([messagesForContact(contactId, channel), isMail ? gmailStatus() : Promise.resolve(null)]);
  const connected = isMail ? Boolean(gmail?.connected) : whatsappConfig().receive;

  if (!messages.length) {
    return (
      <Panel title={isMail ? "Email history" : "WhatsApp messages"}>
        <EmptyState
          icon={isMail ? <Mail size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
          title={connected ? (isMail ? "No emails yet" : "No WhatsApp messages yet") : isMail ? "Gmail is not connected" : "WhatsApp is not connected"}
          action={
            <Link href={isMail ? "/admin/crm/gmail" : "/admin/crm/whatsapp"} className="text-[14px] text-accent-dark underline underline-offset-4">
              {isMail ? (connected ? "Go to Gmail" : "Connect Gmail") : connected ? "Go to WhatsApp" : "Set up WhatsApp"}
            </Link>
          }
        >
          {connected
            ? isMail
              ? "Emails to and from this contact's address appear here after each Gmail sync."
              : "Messages from this contact's WhatsApp or phone number appear here as they arrive."
            : isMail
              ? "Once Gmail is connected, emails to and from this contact appear here."
              : "Once the WhatsApp Business Cloud API is connected, messages from this contact appear here."}
        </EmptyState>
      </Panel>
    );
  }

  if (!isMail) {
    const peer = messages.find((m) => m.peer)?.peer ?? "";
    return (
      <Panel title={`WhatsApp messages (${messages.length})`} bodyClassName="">
        {peer && (
          <div className="border-b border-line px-5 py-3">
            <Link href={`/admin/crm/whatsapp?tab=all&c=${peer.replace(/\D/g, "")}`} className="text-[13px] text-accent-dark underline-offset-4 hover:underline">
              Open the chat to reply
            </Link>
          </div>
        )}
        <ol className="flex flex-col gap-3 bg-[#FBFAF7] px-5 py-5">
          {[...messages].reverse().map((m) => {
            const out = m.direction === "out";
            return (
              <li key={m._id.toString()} className={`flex flex-col ${out ? "items-end" : "items-start"}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3.5 py-2.5 text-[14px] leading-relaxed text-ink ${out ? "rounded-br-sm bg-[#F3ECE1]" : "rounded-bl-sm border border-line bg-white"}`}>
                  <span className="sr-only">{out ? "You: " : "Them: "}</span>
                  {m.body || m.snippet}
                </div>
                <time dateTime={new Date(m.receivedAt).toISOString()} className="mt-1 px-1 text-[11px] text-muted">
                  {formatDate(m.receivedAt, true)}
                </time>
              </li>
            );
          })}
        </ol>
      </Panel>
    );
  }

  return (
    <Panel title={`Email history (${messages.length})`} bodyClassName="">
      <ol className="divide-y divide-line">
        {messages.map((m) => {
          const out = m.direction === "out";
          return (
            <li key={m._id.toString()} className="px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <p className="flex min-w-0 items-start gap-2 text-[14px] text-ink">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${out ? "bg-ivory text-muted" : "bg-[#F3ECE1] text-accent-dark"}`}>
                    {out ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownLeft size={13} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className="sr-only">{out ? "Sent: " : "Received: "}</span>
                    <span className="break-words font-medium">{m.subject || "(no subject)"}</span>
                    <span className="block text-[12px] text-muted">{out ? "You wrote" : `From ${m.fromName || m.fromAddress}`}</span>
                  </span>
                </p>
                <time dateTime={new Date(m.receivedAt).toISOString()} className="shrink-0 text-[12px] text-muted">
                  {formatDate(m.receivedAt, true)}
                </time>
              </div>
              {m.ai?.summary && <p className="ml-8 mt-2 text-[13px] leading-relaxed text-ink">{m.ai.summary}</p>}
              <details className="ml-8 mt-2">
                <summary className="cursor-pointer text-[13px] text-accent-dark underline-offset-4 hover:underline">Show email</summary>
                <div className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-line bg-ivory p-3 text-[13px] leading-relaxed text-ink">
                  {m.body || m.snippet || "(no text)"}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
