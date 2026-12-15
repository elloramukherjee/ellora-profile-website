"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Send, Sparkles } from "lucide-react";
import { ApiError, api } from "@/lib/crm/client";
import { Modal } from "./Modal";
import { Alert, CrmButton, inputClass } from "./ui";

const MAX = 4096;

/**
 * Reply box for one WhatsApp conversation. Nothing is sent until the admin reviews the exact
 * text in a confirmation dialog and approves it. AI suggestions only fill in the box.
 */
export function ReplyComposer({
  peer,
  who,
  canReply,
  windowEndsAt,
  sendReady,
  aiOn,
}: {
  peer: string;
  who: string;
  canReply: boolean;
  windowEndsAt: string | null;
  sendReady: boolean;
  aiOn: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [fromAi, setFromAi] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const disabled = !canReply || !sendReady;

  async function suggest() {
    setSuggesting(true);
    setError(null);
    try {
      const r = await api<{ text: string }>("/api/admin/whatsapp/suggest", { method: "POST", body: { to: peer } });
      setText(r.text);
      setFromAi(true);
      setSent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The AI could not suggest a reply.");
    } finally {
      setSuggesting(false);
    }
  }

  async function send() {
    setSending(true);
    setError(null);
    try {
      await api("/api/admin/whatsapp/reply", { method: "POST", body: { to: peer, text, approved: true } });
      setConfirming(false);
      setText("");
      setFromAi(false);
      setSent(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.fieldErrors?.text ? e.fieldErrors.text[0] ?? e.message : e instanceof Error ? e.message : "The reply was not sent.");
      setConfirming(false);
    } finally {
      setSending(false);
    }
  }

  const until = windowEndsAt
    ? new Date(windowEndsAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : "";

  return (
    <section aria-label="Reply" className="border-t border-line bg-white px-4 py-4 sm:px-5">
      {!sendReady ? (
        <p className="text-[13px] leading-relaxed text-muted">
          Replying from the CRM is not set up yet (WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID). You can still read and sort messages here.
        </p>
      ) : !canReply ? (
        <p className="text-[13px] leading-relaxed text-muted">
          More than 24 hours have passed since their last message. WhatsApp only allows an approved template message now, so reply from the WhatsApp
          Business app or call them.
        </p>
      ) : null}

      {error && (
        <div className="mb-3">
          <Alert tone="red">{error}</Alert>
        </div>
      )}
      {sent && !text && (
        <p role="status" className="mb-2 text-[13px] text-emerald-800">
          Reply sent.
        </p>
      )}

      {!disabled && (
        <>
          <label htmlFor="wa-reply" className="sr-only">
            Reply to {who}
          </label>
          <textarea
            id="wa-reply"
            value={text}
            onChange={(e) => {
              setText(e.target.value.slice(0, MAX));
              setSent(false);
            }}
            rows={3}
            placeholder={`Write a reply to ${who}…`}
            className={`${inputClass} resize-y`}
            aria-describedby="wa-reply-hint"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p id="wa-reply-hint" className="text-[12px] text-muted">
              {fromAi ? "AI draft: read and edit it before sending. " : ""}
              You can reply until {until} · {text.length}/{MAX}
            </p>
            <div className="flex flex-wrap gap-2">
              {aiOn && (
                <CrmButton variant="ghost" size="sm" onClick={suggest} disabled={suggesting || sending}>
                  {suggesting ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
                  {text ? "Suggest another" : "Suggest a reply"}
                </CrmButton>
              )}
              <CrmButton size="sm" onClick={() => setConfirming(true)} disabled={!text.trim() || sending}>
                <Send size={14} aria-hidden="true" />
                Review and send
              </CrmButton>
            </div>
          </div>
        </>
      )}

      <Modal open={confirming} onClose={() => !sending && setConfirming(false)} title="Send this WhatsApp reply?" description={`To ${who} (${peer}), from your WhatsApp Business number.`}>
        <div className="flex flex-col gap-4">
          <div className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-br-sm bg-[#F3ECE1] px-4 py-3 text-[14px] leading-relaxed text-ink">{text}</div>
          {fromAi && <p className="text-[13px] text-amber-800">This text was suggested by AI. Make sure it is accurate before sending.</p>}
          <p className="text-[13px] text-muted">A sent WhatsApp message cannot be taken back.</p>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <CrmButton variant="secondary" onClick={() => setConfirming(false)} disabled={sending}>
              Keep editing
            </CrmButton>
            <CrmButton onClick={send} disabled={sending}>
              {sending ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
              Approve and send
            </CrmButton>
          </div>
        </div>
      </Modal>
    </section>
  );
}

/** Has Gemini sort new messages from unknown numbers while the page is open. */
export function WhatsAppSorter({ unsorted }: { unsorted: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(unsorted);
  const [note, setNote] = useState("");
  const [running, setRunning] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!unsorted || started.current) return;
    started.current = true;
    (async () => {
      setRunning(true);
      try {
        for (let i = 0; i < 40; i++) {
          const r = await api<{ classified: number; unsorted: number; note: string; more: boolean }>("/api/admin/whatsapp/sort", { method: "POST" });
          setLeft(r.unsorted);
          if (r.note) setNote(r.note);
          if (!r.more) break;
        }
      } catch (e) {
        setNote(e instanceof Error ? e.message : "AI sorting stopped.");
      } finally {
        setRunning(false);
        router.refresh();
      }
    })();
  }, [unsorted, router]);

  if (!running && !note) return null;
  return (
    <p role="status" aria-live="polite" className={`mb-4 flex items-center gap-2 text-[13px] ${note ? "text-amber-800" : "text-muted"}`}>
      {running && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}
      {note || `Sorting ${left} new message${left === 1 ? "" : "s"} with AI…`}
    </p>
  );
}
