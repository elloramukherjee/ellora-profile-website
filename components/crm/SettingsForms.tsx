"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { REMINDER_OPTIONS } from "@/lib/crm/constants";
import { api } from "@/lib/crm/client";
import { Alert, CrmButton, Field, inputClass } from "./ui";

type Settings = { duplicateMatchEmail: boolean; duplicateMatchPhone: boolean; defaultReminderMinutes: number; websiteFollowUpDays: number };

export function CrmSettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await api("/api/admin/settings", { method: "PATCH", body: s });
          setMsg({ tone: "green", text: "Saved." });
          router.refresh();
        } catch (err) {
          setMsg({ tone: "red", text: err instanceof Error ? err.message : "Could not save." });
        } finally {
          setBusy(false);
        }
      }}
    >
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-ink">Treat as the same person when…</legend>
        <label className="flex min-h-[40px] items-center gap-3 text-[14px]">
          <input type="checkbox" checked={s.duplicateMatchEmail} onChange={(e) => setS({ ...s, duplicateMatchEmail: e.target.checked })} className="h-5 w-5 accent-[#846A43]" />
          the email address matches (ignoring capital letters)
        </label>
        <label className="flex min-h-[40px] items-center gap-3 text-[14px]">
          <input type="checkbox" checked={s.duplicateMatchPhone} onChange={(e) => setS({ ...s, duplicateMatchPhone: e.target.checked })} className="h-5 w-5 accent-[#846A43]" />
          the phone or WhatsApp number matches (ignoring spaces and the +91 prefix)
        </label>
        <p className="mt-1 text-[12px] text-muted">Matching contacts are updated instead of duplicated when enquiries, emails, messages or imports arrive.</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Default reminder for new follow-ups" htmlFor="set-reminder">
          <select id="set-reminder" value={s.defaultReminderMinutes} onChange={(e) => setS({ ...s, defaultReminderMinutes: Number(e.target.value) })} className={inputClass}>
            {REMINDER_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reply to website enquiries within" htmlFor="set-days" hint="Sets the due date of the automatic follow-up">
          <select id="set-days" value={s.websiteFollowUpDays} onChange={(e) => setS({ ...s, websiteFollowUpDays: Number(e.target.value) })} className={inputClass}>
            {[0, 1, 2, 3, 5].map((d) => (
              <option key={d} value={d}>
                {d === 0 ? "Same day" : `${d} working day${d === 1 ? "" : "s"}`}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div>
        <CrmButton type="submit" disabled={busy}>
          {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
          Save settings
        </CrmButton>
      </div>
    </form>
  );
}

export function BackfillBookingsButton({ pending }: { pending: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <p className="text-[14px] leading-relaxed text-ink">
        {pending === 0
          ? "All website bookings are in the CRM. New ones are added automatically."
          : `${pending} website booking${pending === 1 ? " was" : "s were"} made before the CRM existed (or could not be added at the time).`}
      </p>
      {pending > 0 && (
        <div>
          <CrmButton
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg(null);
              try {
                const r = await api<{ done: number; failed: number }>("/api/admin/bookings/backfill", { method: "POST" });
                setMsg({ tone: r.failed ? "red" : "green", text: `Added ${r.done} booking${r.done === 1 ? "" : "s"} to the CRM${r.failed ? `; ${r.failed} failed (see server logs)` : ""}.` });
                router.refresh();
              } catch (e) {
                setMsg({ tone: "red", text: e instanceof Error ? e.message : "Could not add the bookings." });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
            Add {pending} booking{pending === 1 ? "" : "s"} to the CRM
          </CrmButton>
        </div>
      )}
    </div>
  );
}
