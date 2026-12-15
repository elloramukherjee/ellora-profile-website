"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoaderCircle, Pencil, Plus, Search, UserPlus, X } from "lucide-react";
import {
  BUDGETS,
  CRM_SERVICES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  SERVICE_LABELS,
  SOURCE_LABELS,
} from "@/lib/crm/constants";
import { ApiError, api } from "@/lib/crm/client";
import { ContactFields, type ContactValues } from "./ContactForm";
import { Modal } from "./Modal";
import { Alert, CrmButton, Field, inputClass } from "./ui";

export type LeadValues = {
  title: string;
  service: string;
  source: string;
  budget: string;
  value: number | string;
  priority: string;
  status: string;
  nextFollowUp: string; // yyyy-mm-dd or ""
  notes: string;
  lostReason?: string;
};

const EMPTY_LEAD: LeadValues = {
  title: "",
  service: "web-development",
  source: "manual",
  budget: "",
  value: "",
  priority: "medium",
  status: "new",
  nextFollowUp: "",
  notes: "",
};

export const EMPTY_CONTACT: ContactValues = {
  name: "",
  email: "",
  phone: "",
  whatsapp: "",
  company: "",
  website: "",
  industry: "",
  location: "",
  source: "manual",
  services: [],
  status: "prospect",
  tags: [],
  notes: "",
};

type Picked = { _id: string; name: string; company?: string; email?: string };

export function ContactPicker({ picked, onPick }: { picked: Picked | null; onPick: (c: Picked | null) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Picked[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await api<{ items: Picked[] }>(`/api/admin/contacts?q=${encodeURIComponent(q)}`);
        setResults(r.items.slice(0, 8));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  if (picked) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-accent-light bg-[#F8F4EE] px-3 py-2.5">
        <div className="min-w-0 text-[14px]">
          <p className="font-medium text-ink">{picked.name}</p>
          <p className="truncate text-[12px] text-muted">{[picked.company, picked.email].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" onClick={() => onPick(null)} className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-white" aria-label="Choose another contact">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id="lead-contact-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, email, phone or company"
          className={`${inputClass} pl-9`}
          aria-describedby="lead-contact-hint"
          autoComplete="off"
        />
        {loading && <LoaderCircle size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted" aria-hidden="true" />}
      </div>
      <p id="lead-contact-hint" className="sr-only">
        Type at least two characters, then pick a contact from the list.
      </p>
      {results.length > 0 && (
        <ul className="mt-1 max-h-56 overflow-y-auto rounded-md border border-line bg-white shadow-soft" role="listbox" aria-label="Matching contacts">
          {results.map((c) => (
            <li key={c._id}>
              <button type="button" role="option" aria-selected="false" onClick={() => onPick(c)} className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-ivory">
                <span className="text-[14px] text-ink">{c.name}</span>
                <span className="text-[12px] text-muted">{[c.company, c.email].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim().length >= 2 && !loading && results.length === 0 && <p className="mt-1 text-[12px] text-muted">No matching contacts.</p>}
    </div>
  );
}

export function LeadFields({
  values,
  set,
  errors,
  showStatus = true,
  showSource = true,
}: {
  values: LeadValues;
  set: (p: Partial<LeadValues>) => void;
  errors: Record<string, string[] | undefined>;
  showStatus?: boolean;
  showSource?: boolean;
}) {
  const err = (k: string) => errors[k]?.[0];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Lead name" htmlFor="lead-title" hint="Leave blank to name it after the service and company" className="sm:col-span-2" error={err("title")}>
        <input id="lead-title" value={values.title} onChange={(e) => set({ title: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Interested service" htmlFor="lead-service">
        <select id="lead-service" value={values.service} onChange={(e) => set({ service: e.target.value })} className={inputClass}>
          {CRM_SERVICES.map((s) => (
            <option key={s} value={s}>
              {SERVICE_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
      {showSource && (
        <Field label="Lead source" htmlFor="lead-source">
          <select id="lead-source" value={values.source} onChange={(e) => set({ source: e.target.value })} className={inputClass}>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Estimated budget" htmlFor="lead-budget">
        <input id="lead-budget" list="lead-budgets" value={values.budget} onChange={(e) => set({ budget: e.target.value })} className={inputClass} />
        <datalist id="lead-budgets">
          {BUDGETS.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </Field>
      <Field label="Estimated value (₹)" htmlFor="lead-value" error={err("value")} hint="Used for pipeline value, not revenue">
        <input id="lead-value" type="number" min={0} step={500} inputMode="numeric" value={values.value} onChange={(e) => set({ value: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Priority" htmlFor="lead-priority">
        <select id="lead-priority" value={values.priority} onChange={(e) => set({ priority: e.target.value })} className={inputClass}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </Field>
      {showStatus && (
        <Field label="Status" htmlFor="lead-status">
          <select id="lead-status" value={values.status} onChange={(e) => set({ status: e.target.value })} className={inputClass}>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
      )}
      {values.status === "lost" && (
        <Field label="Reason lost" htmlFor="lead-lost" className="sm:col-span-2">
          <input id="lead-lost" value={values.lostReason ?? ""} onChange={(e) => set({ lostReason: e.target.value })} className={inputClass} />
        </Field>
      )}
      <Field label="Next follow-up" htmlFor="lead-followup" hint="Creates or moves this lead's follow-up">
        <input id="lead-followup" type="date" value={values.nextFollowUp} onChange={(e) => set({ nextFollowUp: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Notes" htmlFor="lead-notes" className="sm:col-span-2">
        <textarea id="lead-notes" rows={3} value={values.notes} onChange={(e) => set({ notes: e.target.value })} className={inputClass} />
      </Field>
    </div>
  );
}

/** Date-only follow-ups are due at 10:00 India time that day. */
export function followUpIso(d: string) {
  return d ? new Date(`${d}T10:00:00+05:30`).toISOString() : null;
}

export function LeadFormButton({
  lead,
  contact,
  label = "New lead",
  size = "md",
  variant = "primary",
}: {
  lead?: LeadValues & { _id: string };
  contact?: Picked;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const editing = Boolean(lead);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<LeadValues>(lead ? { ...EMPTY_LEAD, ...lead } : EMPTY_LEAD);
  const [picked, setPicked] = useState<Picked | null>(contact ?? null);
  const [newContact, setNewContact] = useState(false);
  const [contactValues, setContactValues] = useState<ContactValues>(EMPTY_CONTACT);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    setErrors({});
    const body = { ...values, value: Number(values.value) || 0, nextFollowUp: followUpIso(values.nextFollowUp) };
    try {
      if (editing) {
        await api(`/api/admin/leads/${lead!._id}`, { method: "PATCH", body });
        setOpen(false);
        router.refresh();
      } else {
        if (!picked && !newContact) {
          setError("Choose a contact, or add a new one.");
          setBusy(false);
          return;
        }
        const r = await api<{ id: string }>("/api/admin/leads", {
          method: "POST",
          body: { ...body, ...(newContact ? { newContact: { ...contactValues, source: values.source } } : { contactId: picked!._id }) },
        });
        setOpen(false);
        router.push(`/admin/crm/leads/${r.id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <CrmButton variant={editing ? "secondary" : variant} size={editing ? "sm" : size} onClick={() => setOpen(true)}>
        {editing ? <Pencil size={14} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
        {editing ? "Edit" : label}
      </CrmButton>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={editing ? "Edit lead" : "New lead"} wide>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {error && <Alert tone="red">{error}</Alert>}
          {!editing && (
            <section aria-labelledby="lead-contact-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 id="lead-contact-heading" className="font-sans text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Contact
                </h3>
                {!contact && (
                  <button type="button" onClick={() => setNewContact((v) => !v)} className="flex items-center gap-1.5 text-[13px] text-accent-dark underline-offset-4 hover:underline">
                    {newContact ? (
                      <>
                        <Search size={13} aria-hidden="true" /> Pick an existing contact
                      </>
                    ) : (
                      <>
                        <UserPlus size={13} aria-hidden="true" /> New contact
                      </>
                    )}
                  </button>
                )}
              </div>
              {newContact ? (
                <ContactFields values={contactValues} set={(p) => setContactValues((v) => ({ ...v, ...p }))} errors={{}} idPrefix="lc" compact />
              ) : (
                <ContactPicker picked={picked} onPick={setPicked} />
              )}
            </section>
          )}
          <section aria-label="Lead details">
            {!editing && <h3 className="mb-3 font-sans text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">Lead</h3>}
            <LeadFields values={values} set={(p) => setValues((v) => ({ ...v, ...p }))} errors={errors} />
          </section>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <CrmButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </CrmButton>
            <CrmButton type="submit" disabled={busy}>
              {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
              {editing ? "Save changes" : "Create lead"}
            </CrmButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
