import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowLeft, ArrowUpRight, Check, CheckCheck, CircleAlert, MessageCircle, Sparkles } from "lucide-react";
import { FilterBar, Pagination } from "@/components/crm/FilterBar";
import { MessageActions, type GmailItem } from "@/components/crm/GmailControls";
import { ReplyComposer, WhatsAppSorter } from "@/components/crm/WhatsAppControls";
import { Alert, Badge, EmptyState, PageHeader, Panel, formatDate, type Tone } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { AI_CATEGORY_LABELS, SERVICE_LABELS, label } from "@/lib/crm/constants";
import { geminiConfigured } from "@/lib/crm/gemini";
import { WEBHOOK_PATH, whatsappConfig } from "@/lib/crm/whatsapp";
import { countUnsorted } from "@/services/crm/messageService";
import { WA_TABS, digits, getConversation, listConversations, type WaTab } from "@/services/crm/whatsappService";

export const metadata: Metadata = { title: "WhatsApp" };
export const dynamic = "force-dynamic";

const TAB_LABELS: Record<WaTab, string> = { review: "To review", contacts: "Contacts", ignored: "Ignored", all: "All" };
const CATEGORY_TONE: Record<string, Tone> = { lead: "bronze", client: "green", support: "blue", vendor: "violet", job: "violet", spam: "red" };

function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  return `${h.get("x-forwarded-proto")?.split(",")[0] || (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}

function shortTime(d: Date | string) {
  const date = new Date(d);
  const sameDay = new Date().toDateString() === date.toDateString();
  return date.toLocaleString("en-IN", sameDay ? { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" } : { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function DeliveryMark({ status, error }: { status: string; error: string }) {
  if (status === "failed")
    return (
      <span className="inline-flex items-center gap-1 text-red-800">
        <CircleAlert size={12} aria-hidden="true" /> Not delivered{error ? `: ${error}` : ""}
      </span>
    );
  if (status === "read") return <span className="inline-flex items-center gap-1 text-sky-700"><CheckCheck size={13} aria-hidden="true" /> Read</span>;
  if (status === "delivered") return <span className="inline-flex items-center gap-1"><CheckCheck size={13} aria-hidden="true" /> Delivered</span>;
  return <span className="inline-flex items-center gap-1"><Check size={13} aria-hidden="true" /> Sent</span>;
}

export default async function WhatsAppPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await requireAdminPage();
  const cfg = whatsappConfig();
  const aiOn = geminiConfigured();
  const header = (
    <PageHeader
      eyebrow="Inbox"
      title="WhatsApp"
      description="Messages to your WhatsApp Business number, through Meta's official Cloud API. Replies are only sent when you approve them."
    />
  );

  if (!cfg.receive) {
    const webhook = `${siteOrigin()}${WEBHOOK_PATH}`;
    return (
      <>
        {header}
        <Panel title="WhatsApp is not connected">
          <div className="grid gap-8 text-[14px] leading-relaxed text-ink lg:grid-cols-[1.3fr_1fr]">
            <ol className="flex list-decimal flex-col gap-3 pl-5">
              <li>
                In <strong className="font-medium">Meta for Developers</strong>, create a Business app and add the <strong className="font-medium">WhatsApp</strong> product
                with your business phone number.
              </li>
              <li>
                Copy the <strong className="font-medium">Phone number ID</strong> to <code className="text-[12px]">WHATSAPP_PHONE_NUMBER_ID</code>, and a permanent
                System User token with the <code className="text-[12px]">whatsapp_business_messaging</code> permission to{" "}
                <code className="text-[12px]">WHATSAPP_ACCESS_TOKEN</code>.
              </li>
              <li>
                Copy the <strong className="font-medium">App secret</strong> (App settings → Basic) to <code className="text-[12px]">WHATSAPP_APP_SECRET</code>, and choose
                a long random <code className="text-[12px]">WHATSAPP_VERIFY_TOKEN</code>.
              </li>
              <li>
                In WhatsApp → Configuration, set the callback URL below and the same verify token, then subscribe to the <strong className="font-medium">messages</strong> field.
              </li>
            </ol>
            <div className="rounded-lg border border-line bg-ivory p-5 text-[13px]">
              <p className="font-medium">Callback URL</p>
              <code className="mt-2 block break-all rounded-md border border-line bg-white px-3 py-2 text-[12px] text-ink">{webhook}</code>
              <ul className="mt-4 flex flex-col gap-1.5 text-muted">
                <li>Receiving: {cfg.receive ? "ready" : "needs WHATSAPP_APP_SECRET and WHATSAPP_VERIFY_TOKEN"}</li>
                <li>Replying: {cfg.send ? "ready" : "needs WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID"}</li>
                <li>Only requests signed by Meta are accepted.</li>
              </ul>
            </div>
          </div>
        </Panel>
      </>
    );
  }

  const [list, convo, unsorted] = await Promise.all([
    listConversations({ tab: searchParams.tab, q: searchParams.q, page: Number(searchParams.page) || 1 }),
    searchParams.c ? getConversation(searchParams.c) : Promise.resolve(null),
    countUnsorted("whatsapp"),
  ]);
  const open = Boolean(convo);
  const tabHref = (t: WaTab) => (t === "review" ? "?" : `?tab=${t}`);
  const chatHref = (peer: string) => `?${new URLSearchParams({ ...(list.tab !== "review" ? { tab: list.tab } : {}), ...(searchParams.q ? { q: searchParams.q } : {}), c: digits(peer) })}`;

  const latest = convo?.latestIn;
  const ai = convo?.analysed?.ai;
  const item: GmailItem | null = latest
    ? JSON.parse(
        JSON.stringify({
          ...latest,
          channel: "whatsapp",
          contactName: convo?.contact?.name ?? "",
          contactId: latest.contactId ?? (convo?.contact?._id || null),
          ai: convo?.analysed?.ai ?? latest.ai,
        }),
      )
    : null;
  const details = ai
    ? ([
        ["Name", ai.extracted?.name],
        ["Email", ai.extracted?.email],
        ["Company", ai.extracted?.company],
        ["Service", ai.extracted?.service ? label(SERVICE_LABELS, ai.extracted.service) : ""],
        ["Budget", ai.extracted?.budget],
        ["Wants", ai.extracted?.requirement],
      ].filter(([, v]) => v) as [string, string][])
    : [];
  const who = convo ? convo.contact?.name || convo.name || convo.peer : "";

  return (
    <>
      {header}
      {!cfg.send && (
        <div className="mb-5">
          <Alert tone="amber">Receiving is connected. To reply from the CRM, set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID on the server.</Alert>
        </div>
      )}
      {aiOn && <WhatsAppSorter unsorted={unsorted} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Conversation list */}
        <div className={`min-w-0 ${open ? "hidden lg:block" : ""}`}>
          <nav aria-label="Chat lists" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
            {WA_TABS.map((t) => (
              <Link
                key={t}
                href={tabHref(t)}
                aria-current={list.tab === t ? "page" : undefined}
                className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2.5 text-[14px] ${list.tab === t ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                {TAB_LABELS[t]}
                <span className="rounded-full bg-ivory px-1.5 py-0.5 text-[11px] tabular-nums text-muted">{list.counts[t]}</span>
              </Link>
            ))}
          </nav>
          <FilterBar searchPlaceholder="Search name, number or text" dates={false} selects={[]} />
          {list.items.length === 0 ? (
            <Panel>
              <EmptyState icon={<MessageCircle size={22} aria-hidden="true" />} title={searchParams.q ? "No matching chats" : list.tab === "review" ? "Nothing to review" : "No chats here"}>
                {searchParams.q
                  ? "Try a different search."
                  : list.tab === "review"
                    ? "New messages from numbers that are not in the CRM appear here as they arrive."
                    : "Chats appear here once people message your business number."}
              </EmptyState>
            </Panel>
          ) : (
            <ul className="overflow-hidden rounded-lg border border-line bg-white">
              {list.items.map((c) => {
                const active = convo?.peer === c.peer;
                return (
                  <li key={c.peer} className="border-b border-line last:border-b-0">
                    <Link
                      href={chatHref(c.peer)}
                      aria-current={active ? "true" : undefined}
                      className={`flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-ivory ${active ? "bg-ivory" : ""}`}
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-[14px] font-medium text-ink">{c.contactName || c.name || c.peer}</span>
                        <span className="shrink-0 text-[12px] text-muted">{shortTime(c.lastAt)}</span>
                      </span>
                      <span className="truncate text-[13px] text-muted">
                        {c.lastDirection === "out" ? "You: " : ""}
                        {c.lastBody}
                      </span>
                      {(c.likelyLead || c.pending > 0 || c.contactId) && (
                        <span className="mt-0.5 flex flex-wrap gap-1.5">
                          {c.likelyLead && (
                            <Badge tone="bronze">
                              <Sparkles size={11} aria-hidden="true" /> Likely lead
                            </Badge>
                          )}
                          {c.pending > 0 && <Badge tone="amber">{c.pending} to review</Badge>}
                          {c.contactId && <Badge tone="green">In CRM</Badge>}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4">
            <Pagination page={list.page} pages={list.pages} total={list.total} params={searchParams} noun="chat" />
          </div>
        </div>

        {/* Open conversation */}
        <div className={`min-w-0 ${open ? "" : "hidden lg:block"}`}>
          {!convo ? (
            <Panel>
              <EmptyState icon={<MessageCircle size={22} aria-hidden="true" />} title={searchParams.c ? "Chat not found" : "Choose a chat"}>
                {searchParams.c ? "There are no messages with this number." : "Pick a conversation on the left to read it, add the person to the CRM, or reply."}
              </EmptyState>
            </Panel>
          ) : (
            <section aria-label={`Chat with ${who}`} className="overflow-hidden rounded-lg border border-line bg-white">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                <div className="min-w-0">
                  <Link href={list.tab === "review" ? "?" : `?tab=${list.tab}`} className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink lg:hidden">
                    <ArrowLeft size={14} aria-hidden="true" /> All chats
                  </Link>
                  <h2 className="truncate font-sans text-[17px] font-medium text-ink">{who}</h2>
                  <p className="text-[13px] text-muted">
                    {convo.peer}
                    {convo.name && convo.contact && convo.name !== convo.contact.name ? ` · WhatsApp name: ${convo.name}` : ""}
                  </p>
                </div>
                {convo.contact ? (
                  <Link href={`/admin/crm/contacts/${convo.contact._id}?tab=whatsapp`} className="inline-flex items-center gap-1 text-[13px] text-accent-dark underline-offset-4 hover:underline">
                    Open contact <ArrowUpRight size={13} aria-hidden="true" />
                  </Link>
                ) : (
                  <Badge tone="neutral">Not in the CRM</Badge>
                )}
              </header>

              {(ai?.analyzedAt || item) && (
                <div className="border-b border-line bg-ivory/60 px-4 py-4 sm:px-5">
                  {ai?.analyzedAt && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        {ai.isLead && (
                          <Badge tone="bronze">
                            <Sparkles size={12} aria-hidden="true" /> Likely lead
                          </Badge>
                        )}
                        {ai.category && !(ai.isLead && ai.category === "lead") && <Badge tone={CATEGORY_TONE[ai.category] ?? "neutral"}>{label(AI_CATEGORY_LABELS, ai.category)}</Badge>}
                        {ai.confidence > 0 && <span className="text-[12px] text-muted">{Math.round(ai.confidence * 100)}% sure</span>}
                      </div>
                      {ai.summary && <p className="mt-2 text-[14px] text-ink">{ai.summary}</p>}
                      {ai.error && <p className="mt-1 text-[12px] text-amber-800">AI sorting failed: {ai.error}</p>}
                      {details.length > 0 && (
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-[auto_1fr]">
                          {details.map(([k, v]) => (
                            <div key={k} className="contents">
                              <dt className="text-muted">{k}</dt>
                              <dd className="break-words text-ink">{v}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </>
                  )}
                  {item && item.review !== "imported" && <MessageActions item={item} aiOn={aiOn} />}
                </div>
              )}

              <ol className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto bg-[#FBFAF7] px-4 py-5 sm:px-5" aria-label="Messages">
                {convo.messages.map((m) => {
                  const out = m.direction === "out";
                  return (
                    <li key={m._id.toString()} className={`flex flex-col ${out ? "items-end" : "items-start"}`}>
                      <div
                        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3.5 py-2.5 text-[14px] leading-relaxed text-ink ${
                          out ? "rounded-br-sm bg-[#F3ECE1]" : "rounded-bl-sm border border-line bg-white"
                        }`}
                      >
                        <span className="sr-only">{out ? "You: " : `${who}: `}</span>
                        {m.body || m.snippet}
                      </div>
                      <span className="mt-1 flex flex-wrap gap-2 px-1 text-[11px] text-muted">
                        <time dateTime={new Date(m.receivedAt).toISOString()}>{formatDate(m.receivedAt, true)}</time>
                        {out && <DeliveryMark status={m.delivery?.status ?? ""} error={m.delivery?.error ?? ""} />}
                      </span>
                    </li>
                  );
                })}
              </ol>

              <ReplyComposer
                peer={convo.peer}
                who={who}
                canReply={convo.canReply}
                windowEndsAt={convo.windowEndsAt ? convo.windowEndsAt.toISOString() : null}
                sendReady={cfg.send}
                aiOn={aiOn}
              />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
