import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowUpRight, Bot, ExternalLink, Inbox, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { FilterBar, Pagination } from "@/components/crm/FilterBar";
import { ConnectGmailButton, DisconnectGmailButton, GmailSync, MessageActions, type GmailItem } from "@/components/crm/GmailControls";
import { Alert, Badge, EmptyState, PageHeader, Panel, formatDate, type Tone } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { AI_CATEGORIES, AI_CATEGORY_LABELS, SERVICE_LABELS, label } from "@/lib/crm/constants";
import { gmailRedirectUri } from "@/lib/crm/google";
import { GMAIL_TABS, gmailStatus, listGmailMessages, type GmailTab } from "@/services/crm/gmailService";

export const metadata: Metadata = { title: "Gmail" };
export const dynamic = "force-dynamic";

const TAB_LABELS: Record<GmailTab, string> = {
  review: "To review",
  contacts: "From contacts",
  automated: "Newsletters & notifications",
  ignored: "Ignored",
};

const CATEGORY_TONE: Record<string, Tone> = {
  lead: "bronze",
  client: "green",
  support: "blue",
  vendor: "violet",
  job: "violet",
  newsletter: "neutral",
  spam: "red",
  personal: "neutral",
  other: "neutral",
};

const CONNECT_MESSAGES: Record<string, { tone: "green" | "amber" | "red"; text: string }> = {
  ok: { tone: "green", text: "Gmail is connected (read-only). The first sync is running now; it reads the last 30 days of email." },
  denied: { tone: "amber", text: "Gmail was not connected because access was not allowed on Google's screen." },
  scope: { tone: "amber", text: "Gmail was not connected: please tick the permission to read your email on Google's screen and try again." },
  state: { tone: "red", text: "The Google sign-in expired or was started in another tab. Please click Connect Gmail again." },
  session: { tone: "red", text: "Your CRM session ended during the Google sign-in. Please sign in and connect again." },
  busy: { tone: "red", text: "Too many connection attempts. Please wait ten minutes and try again." },
  token: { tone: "red", text: "Google did not accept the sign-in. Check that the redirect URI below is listed in Google Cloud, then try again." },
  config: { tone: "red", text: "The server is missing its Google or encryption settings (see below)." },
};

function origin() {
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto")?.split(",")[0] || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function gmailLink(account: string, threadId: string) {
  return `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(account)}#all/${encodeURIComponent(threadId)}`;
}

export default async function GmailPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await requireAdminPage();
  const status = await gmailStatus();
  const redirectUri = gmailRedirectUri(origin());
  const flash = CONNECT_MESSAGES[searchParams.connect ?? ""];

  const header = (
    <PageHeader
      eyebrow="Inbox"
      title="Gmail"
      description="Review your emails and add real enquiries to the CRM. Access is read-only: the CRM can never send, change or delete email, and nothing is added until you approve it."
    />
  );

  if (!status.connected) {
    return (
      <>
        {header}
        {flash && (
          <div className="mb-6">
            <Alert tone={flash.tone}>{flash.text}</Alert>
          </div>
        )}
        <Panel title="Connect your Gmail">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div className="flex flex-col gap-4 text-[14px] leading-relaxed text-ink">
              {!status.clientConfigured || !status.encryption ? (
                <EmptyState icon={<Mail size={22} aria-hidden="true" />} title="Gmail is not connected">
                  {!status.clientConfigured && <>The server needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (or the GMAIL_ ones used for booking emails). </>}
                  {!status.encryption && <>CRM_ENCRYPTION_KEY must be set so the Gmail token can be stored encrypted.</>}
                </EmptyState>
              ) : (
                <>
                  <p>Sign in with Google and allow the CRM to <strong className="font-medium">read</strong> your email. Then:</p>
                  <ul className="flex flex-col gap-2 text-muted">
                    <li>• Emails from the last 30 days, and every new one, appear here for review.</li>
                    <li>• Emails from people already in the CRM go straight into their history.</li>
                    <li>
                      • {status.ai ? "Google Gemini suggests which emails are real enquiries and pulls out the details." : "With a Gemini API key, AI also suggests which emails are real enquiries."}
                    </li>
                    <li>• You decide what becomes a contact or lead.</li>
                  </ul>
                  <div className="mt-2">
                    <ConnectGmailButton />
                  </div>
                </>
              )}
            </div>
            <div className="rounded-lg border border-line bg-ivory p-5 text-[13px] leading-relaxed text-ink">
              <p className="flex items-center gap-2 font-medium">
                <ShieldCheck size={16} className="text-accent-dark" aria-hidden="true" /> What the CRM can access
              </p>
              <ul className="mt-3 flex flex-col gap-1.5 text-muted">
                <li>Permission requested: gmail.readonly (read email only)</li>
                <li>The Google token is stored encrypted (AES-256) in MongoDB</li>
                <li>Disconnect at any time here, or from your Google account</li>
              </ul>
              <p className="mt-4 font-medium">Google Cloud setup</p>
              <p className="mt-1 text-muted">Add this to the OAuth client&rsquo;s Authorized redirect URIs:</p>
              <code className="mt-2 block break-all rounded-md border border-line bg-white px-3 py-2 text-[12px] text-ink">{redirectUri}</code>
            </div>
          </div>
        </Panel>
      </>
    );
  }

  const { tab, items, total, page, pages, counts } = await listGmailMessages({
    tab: searchParams.tab,
    category: searchParams.category,
    q: searchParams.q,
    page: Number(searchParams.page) || 1,
  });
  const lastSync = status.lastSyncAt ? new Date(status.lastSyncAt).getTime() : 0;
  const autoSync = status.healthy && (searchParams.connect === "ok" || Date.now() - lastSync > 10 * 60_000 || status.queued > 0);
  const filtered = Boolean(searchParams.q || searchParams.category);

  return (
    <>
      {header}
      {flash && (
        <div className="mb-6">
          <Alert tone={flash.tone}>{flash.text}</Alert>
        </div>
      )}
      {!status.healthy && (
        <div className="mb-6 flex flex-col gap-3">
          <Alert tone="red">{status.lastError || "Gmail needs to be connected again."}</Alert>
          <ConnectGmailButton label="Connect Gmail again" />
        </div>
      )}

      <section aria-label="Gmail connection" className="mb-6 flex flex-col gap-4 rounded-lg border border-line bg-white px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ivory text-accent-dark">
            <Mail size={17} aria-hidden="true" />
          </span>
          <div className="min-w-0 text-[14px]">
            <p className="break-all font-medium text-ink">{status.account}</p>
            <p className="mt-0.5 text-[13px] text-muted">
              Read-only · last synced {status.lastSyncAt ? formatDate(status.lastSyncAt, true) : "never"} ·{" "}
              {status.ai ? (
                <span className="inline-flex items-center gap-1">
                  <Sparkles size={12} className="text-accent-dark" aria-hidden="true" /> AI sorting on
                </span>
              ) : (
                <span>AI sorting not connected (GEMINI_API_KEY)</span>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2 sm:justify-end">
          {status.healthy && <GmailSync auto={autoSync} />}
          <DisconnectGmailButton account={status.account} />
        </div>
      </section>

      <nav aria-label="Email lists" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
        {GMAIL_TABS.map((t) => (
          <Link
            key={t}
            href={t === "review" ? "?" : `?tab=${t}`}
            aria-current={tab === t ? "page" : undefined}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[14px] transition-colors ${
              tab === t ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {TAB_LABELS[t]}
            <span className="rounded-full bg-ivory px-2 py-0.5 text-[12px] tabular-nums text-muted">{counts[t]}</span>
          </Link>
        ))}
      </nav>

      <FilterBar
        searchPlaceholder="Search sender, subject or text"
        dates={false}
        selects={[
          {
            name: "category",
            label: "AI category",
            options: [
              { value: "likely-lead", label: "Likely leads" },
              ...AI_CATEGORIES.map((c) => ({ value: c, label: AI_CATEGORY_LABELS[c] })),
              ...(status.ai ? [{ value: "unsorted", label: "Not sorted yet" }] : []),
            ],
          },
        ]}
      />

      {items.length === 0 ? (
        <Panel>
          <EmptyState icon={<Inbox size={22} aria-hidden="true" />} title={filtered ? "No matching emails" : tab === "review" ? "Nothing to review" : "No emails here"}>
            {filtered
              ? "Try a different search or category."
              : tab === "review"
                ? status.initialSyncDone
                  ? "New emails that need a decision appear here after each sync."
                  : "The first sync has not finished yet. It runs when this page opens, or click Sync now."
                : tab === "contacts"
                  ? "Emails to and from people in the CRM appear here and in each contact's history."
                  : tab === "automated"
                    ? "Newsletters, notifications and no-reply emails are kept separate here."
                    : "Emails you ignore are listed here."}
          </EmptyState>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((m) => {
            const ai = m.ai;
            const x = ai?.extracted;
            const details = [
              ["Name", x?.name],
              ["Phone", x?.phone],
              ["Company", x?.company],
              ["Service", x?.service ? label(SERVICE_LABELS, x.service) : ""],
              ["Budget", x?.budget],
              ["Wants", x?.requirement],
            ].filter(([, v]) => v) as [string, string][];
            const item: GmailItem = JSON.parse(JSON.stringify({ ...m, ai: m.ai }));
            return (
              <li key={m._id.toString()} className="rounded-lg border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="break-words text-[14px] text-ink">
                      {m.direction === "out" ? (
                        <span className="text-muted">You → {m.contactName || m.to[0]}</span>
                      ) : (
                        <>
                          <span className="font-medium">{m.fromName || m.fromAddress}</span>
                          {m.fromName && <span className="ml-1.5 break-all text-[13px] text-muted">{m.fromAddress}</span>}
                        </>
                      )}
                    </p>
                    <h2 className="mt-1 break-words font-sans text-[16px] font-medium leading-snug text-ink">{m.subject}</h2>
                  </div>
                  <time dateTime={new Date(m.receivedAt).toISOString()} className="shrink-0 text-[13px] text-muted">
                    {formatDate(m.receivedAt, true)}
                  </time>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {ai?.isLead && (
                    <Badge tone="bronze">
                      <Sparkles size={12} aria-hidden="true" /> Likely lead
                    </Badge>
                  )}
                  {ai?.category && !(ai.isLead && ai.category === "lead") && (
                    <Badge tone={CATEGORY_TONE[ai.category] ?? "neutral"}>{label(AI_CATEGORY_LABELS, ai.category)}</Badge>
                  )}
                  {ai?.category && ai.confidence > 0 && <span className="text-[12px] text-muted">{Math.round(ai.confidence * 100)}% sure</span>}
                  {m.automated && (
                    <Badge tone="neutral">
                      <Bot size={12} aria-hidden="true" /> Automated
                    </Badge>
                  )}
                  {m.direction === "out" && <Badge tone="neutral">Sent</Badge>}
                  {m.review === "imported" && <Badge tone="green">Added to CRM</Badge>}
                  {m.contactId && (
                    <Link href={`/admin/crm/contacts/${m.contactId}?tab=email`} className="inline-flex items-center gap-1 text-[13px] text-accent-dark underline-offset-4 hover:underline">
                      {m.contactName || "Contact"} <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  )}
                  {m.leadId && (
                    <Link href={`/admin/crm/leads/${m.leadId}`} className="inline-flex items-center gap-1 text-[13px] text-accent-dark underline-offset-4 hover:underline">
                      Lead <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  )}
                </div>

                {ai?.summary ? (
                  <p className="mt-3 text-[14px] leading-relaxed text-ink">{ai.summary}</p>
                ) : (
                  <p className="mt-3 line-clamp-2 text-[14px] leading-relaxed text-muted">{m.snippet}</p>
                )}
                {ai?.error && <p className="mt-2 text-[12px] text-amber-800">AI sorting failed: {ai.error}</p>}

                {details.length > 0 && (
                  <dl className="mt-3 grid gap-x-6 gap-y-1.5 rounded-md bg-ivory px-4 py-3 text-[13px] sm:grid-cols-[auto_1fr]">
                    {details.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd className="break-words text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                <details className="group mt-3">
                  <summary className="cursor-pointer text-[13px] text-accent-dark underline-offset-4 hover:underline">Show email</summary>
                  <div className="mt-2 max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-line bg-ivory p-4 text-[13px] leading-relaxed text-ink">
                    {m.body || m.snippet || "(no text)"}
                  </div>
                  {m.threadId && (
                    <a
                      href={gmailLink(status.account, m.threadId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline"
                    >
                      Open in Gmail <ExternalLink size={12} aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </details>

                <MessageActions item={item} aiOn={status.ai} />
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-6">
        <Pagination page={page} pages={pages} total={total} params={searchParams} noun="email" />
      </div>
    </>
  );
}
