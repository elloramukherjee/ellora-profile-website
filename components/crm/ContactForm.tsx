"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle, Plus, Pencil } from "lucide-react";
import {
  CONTACT_STATUSES,
  CONTACT_STATUS_LABELS,
  CRM_SERVICES,
  LEAD_SOURCES,
  SERVICE_LABELS,
  SOURCE_LABELS,
} from "@/lib/crm/constants";
import { ApiError, api } from "@/lib/crm/client";
import { Modal } from "./Modal";
import { Alert, CrmButton, Field, inputClass } from "./ui";

export type ContactValues = {
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  company: string;
  website: string;
  industry: string;
  location: string;
  source: string;
  services: string[];
  status: string;
  tags: string[];
  notes: string;
};

const EMPTY: ContactValues = {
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

type Errors = Record<string, string[] | undefined>;

/** The fields themselves, reused by the "new lead" form. */
export function ContactFields({
  values,
  set,
  errors,
  idPrefix = "c",
  compact = false,
}: {
  values: ContactValues;
  set: (patch: Partial<ContactValues>) => void;
  errors: Errors;
  idPrefix?: string;
  compact?: boolean;
}) {
  const err = (k: string) => errors[k]?.[0];
  const text = (k: keyof ContactValues, labelText: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={labelText} htmlFor={`${idPrefix}-${k}`} error={err(k)} required={k === "name"}>
      <input
        id={`${idPrefix}-${k}`}
        value={values[k] as string}
        onChange={(e) => set({ [k]: e.target.value })}
        aria-invalid={Boolean(err(k)) || undefined}
        aria-describedby={err(k) ? `${idPrefix}-${k}-error` : undefined}
        className={inputClass}
        {...props}
      />
    </Field>
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {text("name", "Full name", { autoComplete: "off" })}
      {text("email", "Email", { type: "email", inputMode: "email" })}
      {text("phone", "Phone", { type: "tel", inputMode: "tel", placeholder: "+91 …" })}
      {text("whatsapp", "WhatsApp number", { type: "tel", inputMode: "tel", placeholder: "Same as phone? Leave blank" })}
      {text("company", "Company")}
      {!compact && text("website", "Website", { placeholder: "example.com" })}
      {!compact && text("industry", "Industry")}
      {!compact && text("location", "Location")}
      {!compact && (
        <>
          <Field label="Lead source" htmlFor={`${idPrefix}-source`}>
            <select id={`${idPrefix}-source`} value={values.source} onChange={(e) => set({ source: e.target.value })} className={inputClass}>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status" htmlFor={`${idPrefix}-status`}>
            <select id={`${idPrefix}-status`} value={values.status} onChange={(e) => set({ status: e.target.value })} className={inputClass}>
              {CONTACT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CONTACT_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 text-[13px] font-medium text-ink">Interested services</legend>
            <div className="flex flex-wrap gap-2">
              {CRM_SERVICES.map((s) => {
                const on = values.services.includes(s);
                return (
                  <label
                    key={s}
                    className={`flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] transition-colors ${
                      on ? "border-accent bg-[#F4EEE4] text-ink" : "border-line text-muted hover:border-accent-light"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={on}
                      onChange={() => set({ services: on ? values.services.filter((x) => x !== s) : [...values.services, s] })}
                    />
                    {SERVICE_LABELS[s]}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field label="Tags" htmlFor={`${idPrefix}-tags`} hint="Separate tags with commas" className="sm:col-span-2" error={err("tags")}>
            <input
              id={`${idPrefix}-tags`}
              defaultValue={values.tags.join(", ")}
              onBlur={(e) => set({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })}
              onChange={(e) => set({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })}
              className={inputClass}
              placeholder="e.g. referral, bangalore"
            />
          </Field>
          <Field label="Notes" htmlFor={`${idPrefix}-notes`} className="sm:col-span-2" error={err("notes")}>
            <textarea
              id={`${idPrefix}-notes`}
              value={values.notes}
              onChange={(e) => set({ notes: e.target.value })}
              rows={3}
              className={inputClass}
            />
          </Field>
        </>
      )}
    </div>
  );
}

export function ContactFormButton({ contact }: { contact?: ContactValues & { _id: string } }) {
  const router = useRouter();
  const editing = Boolean(contact);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<ContactValues>(contact ? { ...EMPTY, ...contact } : EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<ContactValues>) => setValues((v) => ({ ...v, ...patch }));

  async function save(allowDuplicate = false) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      if (editing) {
        await api(`/api/admin/contacts/${contact!._id}`, { method: "PATCH", body: values });
        setOpen(false);
        router.refresh();
      } else {
        const r = await api<{ id: string }>("/api/admin/contacts", { method: "POST", body: { contact: values, allowDuplicate } });
        setOpen(false);
        router.push(`/admin/crm/contacts/${r.id}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
        if (e.fieldErrors) setErrors(e.fieldErrors);
        setDup(e.status === 409 ? extractDuplicate(e) : null);
      } else setError("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {editing ? (
        <CrmButton variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <Pencil size={14} aria-hidden="true" /> Edit
        </CrmButton>
      ) : (
        <CrmButton onClick={() => setOpen(true)}>
          <Plus size={16} aria-hidden="true" /> Add contact
        </CrmButton>
      )}
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={editing ? "Edit contact" : "Add contact"} wide>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex flex-col gap-5"
        >
          {error && (
            <Alert tone="red">
              {error}
              {dup && (
                <span className="mt-2 flex flex-wrap items-center gap-3">
                  <Link href={`/admin/crm/contacts/${dup.id}`} className="font-medium underline underline-offset-4">
                    Open {dup.name}
                  </Link>
                  {!editing && (
                    <button type="button" className="underline underline-offset-4" onClick={() => save(true)}>
                      It&apos;s a different person: add anyway
                    </button>
                  )}
                </span>
              )}
            </Alert>
          )}
          <ContactFields values={values} set={set} errors={errors} />
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <CrmButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </CrmButton>
            <CrmButton type="submit" disabled={busy}>
              {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
              {editing ? "Save changes" : "Add contact"}
            </CrmButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** The API puts the matching contact in the error body; ApiError keeps extra fields on the instance. */
function extractDuplicate(e: ApiError) {
  const d = (e as unknown as { duplicate?: { id: string; name: string } }).duplicate;
  return d ?? null;
}
