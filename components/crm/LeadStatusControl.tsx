"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/lib/crm/constants";
import { api } from "@/lib/crm/client";
import { Modal } from "./Modal";
import { Alert, CrmButton, Field, inputClass } from "./ui";

/** Change a lead's stage, mark it lost (with a reason) or convert it into a customer. */
export function LeadStatusControl({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askLost, setAskLost] = useState(false);
  const [reason, setReason] = useState("");

  async function change(to: string, lostReason = "") {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/leads/${id}/status`, { method: "POST", body: { status: to, lostReason } });
      setAskLost(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change the status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="red">{error}</Alert>}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Pipeline stage" htmlFor="lead-stage">
          <select
            id="lead-stage"
            value={status}
            disabled={busy}
            onChange={(e) => (e.target.value === "lost" ? setAskLost(true) : change(e.target.value))}
            className={`${inputClass} w-auto min-w-[180px]`}
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        {status !== "won" && (
          <CrmButton onClick={() => change("won")} disabled={busy}>
            {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
            Convert to customer
          </CrmButton>
        )}
      </div>
      <Modal open={askLost} onClose={() => setAskLost(false)} title="Mark as lost">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            change("lost", reason);
          }}
        >
          <Field label="Why was it lost? (optional)" htmlFor="lost-reason">
            <input id="lost-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} placeholder="e.g. Budget, timing, chose another provider" maxLength={300} />
          </Field>
          <div className="flex justify-end gap-2">
            <CrmButton variant="secondary" onClick={() => setAskLost(false)}>
              Cancel
            </CrmButton>
            <CrmButton type="submit" disabled={busy}>
              Mark as lost
            </CrmButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
