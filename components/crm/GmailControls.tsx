"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CircleCheck, EyeOff, Link2, LoaderCircle, LogIn, RefreshCw, RotateCcw, Sparkles, Unplug, UserPlus } from "lucide-react";
import { ApiError, api } from "@/lib/crm/client";
import { ContactFields, type ContactValues } from "./ContactForm";
import { ContactPicker, EMPTY_CONTACT, LeadFields, followUpIso, type LeadValues } from "./LeadForm";
import { ConfirmButton, Modal } from "./Modal";
import { Alert, CrmButton } from "./ui";

/* ─── Connect / disconnect ─── */

export function ConnectGmailButton({ label = "Connect Gmail" }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-3">
      {error && <Alert tone="red">{error}</Alert>}
      <CrmButton
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await api<{ url: string }>("/api/admin/integrations/gmail/connect", { method: "POST" });
            window.location.assign(r.url);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not start the Google sign-in.");
            setBusy(false);
          }
        }}
      >
        {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <LogIn size={16} aria-hidden="true" />}
        {label}
      </CrmButton>
    </div>
  );
}

export function DisconnectGmailButton({ account }: { account: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label="Disconnect"
      title="Disconnect Gmail?"
      confirmLabel="Disconnect"
      variant="secondary"
      icon={<Unplug size={14} aria-hidden="true" />}
      message={
        <>
          <p>
            The CRM will stop reading <strong className="font-medium">{account}</strong> and Google will be asked to withdraw its access.
          </p>
          <p className="mt-2 text-muted">
            Emails already linked to a contact stay in that contact&rsquo;s history. Emails you have not added to the CRM are deleted from
            the CRM (they stay in Gmail).
          </p>
        </>
      }
      onConfirm={async () => {
        await api("/api/admin/integrations/gmail", { method: "DELETE" });
        router.refresh();
      }}
    />
  );
}

/* ─── Sync ─── */

type Progress = { busy?: boolean; fetched: number; stored: number; linked: number; classified: number; queued: number; unsorted: number; aiNote: string; more: boolean };

export function GmailSync({ auto }: { auto: boolean }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [totals, setTotals] = useState({ fetched: 0, stored: 0, linked: 0, classified: 0, queued: 0, unsorted: 0 });
  const [message, setMessage] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const started = useRef(false);

  async function run() {
    if (running) return;
    setRunning(true);
    setError(null);
    setNote("");
    setMessage("Checking Gmail for new emails…");
    const t = { fetched: 0, stored: 0, linked: 0, classified: 0, queued: 0, unsorted: 0 };
    let busyTries = 0;
    try {
      for (let step = 0; step < 150; step++) {
        const { progress: p } = await api<{ progress: Progress }>("/api/admin/gmail/sync", { method: "POST" });
        if (p.busy) {
          if (++busyTries > 20) throw new Error("Another sync is still running. Please try again in a minute.");
          setMessage("Another sync is running; waiting for it to finish…");
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        t.fetched += p.fetched;
        t.stored += p.stored;
        t.linked += p.linked;
        t.classified += p.classified;
        t.queued = p.queued;
        t.unsorted = p.unsorted;
        setTotals({ ...t });
        if (p.aiNote) setNote(p.aiNote);
        const parts = [`${t.fetched} email${t.fetched === 1 ? "" : "s"} read`];
        if (p.queued) parts.push(`${p.queued} to go`);
        if (t.classified) parts.push(`${t.classified} sorted by AI`);
        setMessage(`Syncing… ${parts.join(" · ")}`);
        if (!p.more) break;
        if (step % 3 === 2) router.refresh();
      }
      setMessage(
        t.stored
          ? `Up to date. ${t.stored} new email${t.stored === 1 ? "" : "s"}${t.linked ? `, ${t.linked} from people already in the CRM` : ""}.`
          : "Up to date. No new emails.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "The sync stopped. Please try again.");
      setMessage("");
    } finally {
      setRunning(false);
      router.refresh();
    }
  }

  useEffect(() => {
    if (auto && !started.current) {
      started.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <CrmButton variant="secondary" size="sm" onClick={run} disabled={running}>
        <RefreshCw size={14} className={running ? "animate-spin" : ""} aria-hidden="true" />
        {running ? "Syncing…" : "Sync now"}
      </CrmButton>
      <p className="min-h-[18px] text-[12px] text-muted sm:text-right" role="status" aria-live="polite">
        {message}
        {running && totals.unsorted > 0 && !totals.queued ? ` · ${totals.unsorted} left to sort` : ""}
      </p>
      {note && <p className="max-w-sm text-[12px] text-amber-800 sm:text-right">{note}</p>}
      {error && (
        <p role="alert" className="max-w-sm text-[12px] text-red-800 sm:text-right">
          {error}
        </p>
      )}
    </div>
  );
}

/* ─── Actions on one email ─── */

export type GmailItem = {
  _id: string;
  channel?: "gmail" | "whatsapp";
  subject: string;
  fromName: string;
  fromAddress: string;
  direction: "in" | "out";
  review: "pending" | "imported" | "linked" | "ignored";
  contactId: string | null;
  contactName?: string;
  leadId: string | null;
  ai?: {
    category?: string;
    isLead?: boolean;
    summary?: string;
    analyzedAt?: string | null;
    extracted?: { name?: string; email?: string; phone?: string; company?: string; service?: string; budget?: string; requirement?: string; urgency?: string };
  };
};

const apiBase = (item: GmailItem) => (item.channel === "whatsapp" ? "/api/admin/whatsapp/messages" : "/api/admin/gmail/messages");

function nameFromAddress(address: string) {
  if (!address.includes("@")) return "";
  const local = address.split("@")[0] ?? "";
  return local
    .replace(/[._-]+/g, " ")
    .replace(/\d+/g, "")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function MessageActions({ item, aiOn }: { item: GmailItem; aiOn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "ignore" | "restore" | "classify") {
    setBusy(action);
    setError(null);
    try {
      await api(`${apiBase(item)}/${item._id}`, { method: "POST", body: { action } });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const received = item.direction === "in";
  const canAdd = received && item.review !== "imported" && item.review !== "ignored";
  return (
    <div className="mt-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {canAdd && <AddToCrmButton item={item} primary={Boolean(item.ai?.isLead)} />}
        {received && item.review === "pending" && <LinkContactButton item={item} />}
        {item.review === "pending" && (
          <CrmButton variant="ghost" size="sm" onClick={() => act("ignore")} disabled={busy !== null}>
            {busy === "ignore" ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
            {item.channel === "whatsapp" ? "Ignore chat" : "Ignore"}
          </CrmButton>
        )}
        {item.review === "ignored" && (
          <CrmButton variant="secondary" size="sm" onClick={() => act("restore")} disabled={busy !== null}>
            {busy === "restore" ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <RotateCcw size={14} aria-hidden="true" />}
            Move back to review
          </CrmButton>
        )}
        {aiOn && received && item.review !== "ignored" && (
          <CrmButton variant="ghost" size="sm" onClick={() => act("classify")} disabled={busy !== null}>
            {busy === "classify" ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
            {item.ai?.analyzedAt ? "Sort again" : "Sort with AI"}
          </CrmButton>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

function AddToCrmButton({ item, primary }: { item: GmailItem; primary: boolean }) {
  const router = useRouter();
  const x = item.ai?.extracted ?? {};
  const wa = item.channel === "whatsapp";
  const initialContact = (): ContactValues => ({
    ...EMPTY_CONTACT,
    name: x.name || item.fromName || nameFromAddress(item.fromAddress),
    email: wa ? x.email ?? "" : x.email || item.fromAddress,
    phone: x.phone || (wa ? item.fromAddress : ""),
    whatsapp: wa ? item.fromAddress : "",
    company: x.company ?? "",
    source: wa ? "whatsapp" : "gmail",
    services: x.service && x.service !== "other" ? [x.service] : [],
  });
  const initialLead = (): LeadValues => ({
    title: "",
    service: x.service || "other",
    source: wa ? "whatsapp" : "gmail",
    budget: x.budget ?? "",
    value: "",
    priority: x.urgency === "high" ? "high" : x.urgency === "low" ? "low" : "medium",
    status: "new",
    nextFollowUp: "",
    notes: [x.requirement || item.ai?.summary || "", wa ? "From WhatsApp." : `From the email “${item.subject}”.`].filter(Boolean).join("\n\n"),
  });

  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState<ContactValues>(initialContact);
  const [withLead, setWithLead] = useState(item.ai?.isLead ?? item.ai?.category === "lead");
  const [lead, setLead] = useState<LeadValues>(initialLead);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ contactId: string; leadId: string | null; createdContact: boolean; alsoLinked: number } | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const r = await api<{ contactId: string; leadId: string | null; createdContact: boolean; alsoLinked: number }>(
        `${apiBase(item)}/${item._id}/convert`,
        {
          method: "POST",
          body: {
            contact: { ...contact, source: wa ? "whatsapp" : "gmail" },
            lead: withLead ? { ...lead, value: Number(lead.value) || 0, nextFollowUp: followUpIso(lead.nextFollowUp) } : null,
          },
        },
      );
      setDone(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add to the CRM.");
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (busy) return;
    setOpen(false);
    if (done) router.refresh();
  }

  return (
    <>
      <CrmButton
        size="sm"
        variant={primary ? "primary" : "secondary"}
        onClick={() => {
          setDone(null);
          setContact(initialContact());
          setLead(initialLead());
          setOpen(true);
        }}
      >
        <UserPlus size={14} aria-hidden="true" />
        {item.contactId ? "Create a lead" : "Add to CRM"}
      </CrmButton>
      <Modal open={open} onClose={close} title={done ? "Added to the CRM" : "Add to the CRM"} description={done ? undefined : wa ? "From this WhatsApp chat. Check the details before saving." : `From “${item.subject}”. Check the details before saving.`} wide>
        {done ? (
          <div className="flex flex-col gap-4 text-[14px] text-ink">
            <p className="flex items-start gap-2">
              <CircleCheck size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>
                {done.createdContact ? "New contact created" : "Added to the existing contact (only empty details were filled in)"}
                {done.leadId ? ", with a new lead." : "."}
                {done.alsoLinked ? ` ${done.alsoLinked} other ${wa ? "message" : "email"}${done.alsoLinked === 1 ? "" : "s"} from this sender were linked too.` : ""}
              </span>
            </p>
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Link href={`/admin/crm/contacts/${done.contactId}`} className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-[14px] font-medium text-ink hover:border-accent">
                Open contact
              </Link>
              {done.leadId && (
                <Link href={`/admin/crm/leads/${done.leadId}`} className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-[14px] font-medium text-ink hover:border-accent">
                  Open lead
                </Link>
              )}
              <CrmButton onClick={close}>{wa ? "Back to chat" : "Back to emails"}</CrmButton>
            </div>
          </div>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {error && <Alert tone="red">{error}</Alert>}
            {item.contactId ? (
              <p className="rounded-md border border-line bg-ivory px-3 py-2.5 text-[14px] text-ink">
                Contact: <strong className="font-medium">{item.contactName || item.fromAddress}</strong> (already in the CRM)
              </p>
            ) : (
              <section aria-labelledby={`c-${item._id}`} className="flex flex-col gap-3">
                <h3 id={`c-${item._id}`} className="font-sans text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Contact
                </h3>
                <ContactFields values={contact} set={(p) => setContact((v) => ({ ...v, ...p }))} errors={errors} idPrefix={`gc-${item._id}`} compact />
                <p className="text-[12px] text-muted">If someone with this email or phone is already in the CRM, their empty details are filled in instead.</p>
              </section>
            )}
            <label className="flex items-center gap-2.5 text-[14px] text-ink">
              <input type="checkbox" checked={withLead} onChange={(e) => setWithLead(e.target.checked)} className="h-4 w-4 accent-[#846A43]" />
              Also create a lead
            </label>
            {withLead && (
              <section aria-label="Lead details">
                <LeadFields values={lead} set={(p) => setLead((v) => ({ ...v, ...p }))} errors={errors} showSource={false} />
              </section>
            )}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <CrmButton variant="secondary" onClick={close} disabled={busy}>
                Cancel
              </CrmButton>
              <CrmButton type="submit" disabled={busy || (Boolean(item.contactId) && !withLead)}>
                {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
                {item.contactId ? "Create lead" : withLead ? "Save contact and lead" : "Save contact"}
              </CrmButton>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

function LinkContactButton({ item }: { item: GmailItem }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ _id: string; name: string; company?: string; email?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <CrmButton variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Link2 size={14} aria-hidden="true" />
        Link to contact
      </CrmButton>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Link to a contact"
        description={item.channel === "whatsapp" ? "This chat is added to the contact's history, including later messages from this number." : "The email is added to the contact's history. Other emails from this sender are linked too."}
      >
        <div className="flex flex-col gap-4">
          {error && <Alert tone="red">{error}</Alert>}
          <ContactPicker picked={picked} onPick={setPicked} />
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <CrmButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </CrmButton>
            <CrmButton
              disabled={!picked || busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await api(`${apiBase(item)}/${item._id}`, { method: "POST", body: { action: "link", contactId: picked!._id } });
                  setOpen(false);
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Could not link the email.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
              {item.channel === "whatsapp" ? "Link chat" : "Link email"}
            </CrmButton>
          </div>
        </div>
      </Modal>
    </>
  );
}
