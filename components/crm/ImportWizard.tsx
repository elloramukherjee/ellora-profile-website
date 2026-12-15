"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { api, ApiError } from "@/lib/crm/client";
import { CRM_SERVICES, LEAD_STATUSES, LEAD_STATUS_LABELS, SERVICE_LABELS } from "@/lib/crm/constants";
import { DUPLICATE_MODES, IMPORT_FIELDS, IMPORT_LIMITS, type DuplicateMode, type ImportFieldKey } from "@/lib/crm/import/fields";
import { Alert, CrmButton, Panel, btn, inputClass } from "./ui";

type Uploaded = {
  id: string;
  fileName: string;
  sheetName: string;
  sheetNames: string[];
  headers: string[];
  rowCount: number;
  sample: string[][];
  suggested: (ImportFieldKey | "")[];
};
type Options = { createLeads: boolean; duplicateMode: DuplicateMode; defaultService: string; defaultLeadStatus: string; tag: string };
type Preview = {
  total: number;
  newContacts: number;
  existing: number;
  inFileDuplicates: number;
  invalid: number;
  willImport: number;
  leads: number;
  issues: { row: number; kind: "error" | "duplicate" | "existing"; reason: string }[];
  issuesTotal: number;
  preview: { row: number; name: string; email: string; phone: string; company: string; service: string; stage: string; value: number; outcome: string; note: string }[];
};
type Summary = { created: number; updated: number; unchanged: number; skipped: number; failed: number; leads: number };
type Progress = { processed: number; total: number; summary: Summary; problems: number; done: boolean };

const STEPS = ["Upload", "Match columns", "Review", "Import"] as const;
const LEAD_KEYS = new Set(IMPORT_FIELDS.filter((f) => f.group === "lead").map((f) => f.key as string));
const nf = new Intl.NumberFormat("en-IN");
const today = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Steps({ current }: { current: number }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-[13px]" aria-label="Import steps">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === current ? "step" : undefined} className={`flex items-center gap-2 ${i === current ? "font-medium text-ink" : i < current ? "text-accent-dark" : "text-muted"}`}>
          <span className={`flex h-6 w-6 items-center justify-center rounded-full border text-[12px] ${i === current ? "border-ink bg-ink text-white" : i < current ? "border-accent bg-[#F4EEE4] text-accent-dark" : "border-line bg-white"}`}>
            {i < current ? "✓" : i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  );
}

const OUTCOME: Record<string, [string, string]> = {
  new: ["New", "bg-emerald-50 text-emerald-800 border-emerald-200"],
  existing: ["Matches existing", "bg-sky-50 text-sky-800 border-sky-200"],
  duplicate: ["Duplicate in file", "bg-amber-50 text-amber-800 border-amber-200"],
  error: ["Problem", "bg-red-50 text-red-800 border-red-200"],
};

export function ImportWizard() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [up, setUp] = useState<Uploaded | null>(null);
  const [mapping, setMapping] = useState<(ImportFieldKey | "")[]>([]);
  const [opts, setOpts] = useState<Options>({ createLeads: false, duplicateMode: "fill", defaultService: "other", defaultLeadStatus: "new", tag: "" });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [prog, setProg] = useState<Progress | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");

  async function upload(f: File, sheet?: string) {
    setError("");
    const ext = f.name.toLowerCase().split(".").pop();
    if (!["xlsx", "xls", "csv"].includes(ext ?? "")) return setError("Please choose an Excel file (.xlsx or .xls) or a CSV file.");
    if (f.size > IMPORT_LIMITS.maxBytes) return setError("The file is larger than 5 MB. Please split it into smaller files.");
    setBusy(true);
    try {
      if (up) await api(`/api/admin/import/${up.id}`, { method: "DELETE" }).catch(() => undefined);
      const form = new FormData();
      form.append("file", f);
      if (sheet) form.append("sheet", sheet);
      const r = await api<Uploaded & { ok: true }>("/api/admin/import", { method: "POST", form });
      setFile(f);
      setUp(r);
      setMapping(r.suggested);
      setOpts((o) => ({ ...o, createLeads: r.suggested.some((k) => k && LEAD_KEYS.has(k)), tag: o.tag || `Import ${today()}` }));
      setPreview(null);
      setStep(1);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  function setColumn(i: number, key: ImportFieldKey | "") {
    setMapping((m) => m.map((v, j) => (j === i ? key : key && v === key ? "" : v)));
  }

  const body = () => ({
    mapping: Object.fromEntries(mapping.map((k, i) => [k, i]).filter(([k]) => k && (opts.createLeads || !LEAD_KEYS.has(k as string)))),
    options: { ...opts, tag: opts.tag.trim() },
  });

  async function check() {
    setError("");
    setBusy(true);
    try {
      setPreview(await api<Preview & { ok: true }>(`/api/admin/import/${up!.id}/preview`, { method: "POST", body: body() }));
      setStep(2);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function run(first: boolean) {
    setError("");
    setStep(3);
    setBusy(true);
    try {
      let p = await api<Progress & { ok: true }>(`/api/admin/import/${up!.id}/run`, { method: "POST", body: first ? { start: body() } : {} });
      setProg(p);
      while (!p.done) {
        p = await api<Progress & { ok: true }>(`/api/admin/import/${up!.id}/run`, { method: "POST", body: {} });
        setProg(p);
      }
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function startOver() {
    if (up && step < 3) await api(`/api/admin/import/${up.id}`, { method: "DELETE" }).catch(() => undefined);
    setStep(0);
    setUp(null);
    setFile(null);
    setPreview(null);
    setProg(null);
    setError("");
    if (fileRef.current) fileRef.current.value = "";
    router.refresh();
  }

  const mappedName = mapping.includes("name") || mapping.includes("firstName");
  const mappedReach = mapping.includes("email") || mapping.includes("phone") || mapping.includes("whatsapp");

  return (
    <Panel title="Import contacts and leads" bodyClassName="p-5 md:p-6">
      <Steps current={step} />
      {error && (
        <div className="mb-5">
          <Alert tone="red">{error}</Alert>
        </div>
      )}

      {step === 0 && (
        <div>
          <label
            htmlFor="import-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) upload(f);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors ${drag ? "border-accent bg-[#F8F4EE]" : "border-line bg-ivory/50 hover:border-accent-light"}`}
          >
            <FileSpreadsheet size={32} className="text-accent-dark" aria-hidden="true" />
            <span className="mt-3 text-[15px] font-medium text-ink">{busy ? "Reading your file…" : "Drop an Excel or CSV file here, or click to choose"}</span>
            <span className="mt-1 text-[13px] text-muted">.xlsx, .xls or .csv · up to 5 MB and {nf.format(IMPORT_LIMITS.maxRows)} rows · first row = column names</span>
            <input
              ref={fileRef}
              id="import-file"
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
              }}
            />
          </label>
          <p className="mt-4 text-[13px] text-muted">
            Not sure how to lay out your file? Download the template:{" "}
            <a href="/api/admin/import/template" className="text-accent-dark underline underline-offset-4">
              Excel
            </a>{" "}
            or{" "}
            <a href="/api/admin/import/template?format=csv" className="text-accent-dark underline underline-offset-4">
              CSV
            </a>
            . Nothing is added to the CRM until you review and confirm.
          </p>
        </div>
      )}

      {step === 1 && up && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-ivory px-4 py-3 text-[14px]">
            <p>
              <span className="font-medium text-ink">{up.fileName}</span>
              <span className="text-muted"> · {nf.format(up.rowCount)} rows · {up.headers.length} columns</span>
            </p>
            {up.sheetNames.length > 1 && (
              <label className="flex items-center gap-2 text-[13px] text-muted">
                Sheet
                <select className={`${inputClass} w-auto py-1.5`} value={up.sheetName} disabled={busy} onChange={(e) => file && upload(file, e.target.value)}>
                  {up.sheetNames.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="relative overflow-x-auto rounded-md border border-line">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <caption className="sr-only">Match each column in your file to a CRM field</caption>
              <thead className="border-b border-line bg-ivory/60 text-[12px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Column in your file</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Example values</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Import as</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {up.headers.map((h, i) => (
                  <tr key={i}>
                    <th scope="row" className="px-4 py-2.5 font-medium text-ink">{h}</th>
                    <td className="max-w-[280px] px-4 py-2.5 text-[13px] text-muted">
                      <span className="line-clamp-2">{up.sample.map((r) => r[i]).filter(Boolean).slice(0, 3).join(" · ") || "—"}</span>
                    </td>
                    <td className="px-4 py-2">
                      <select aria-label={`Import "${h}" as`} className={`${inputClass} py-2`} value={mapping[i] ?? ""} onChange={(e) => setColumn(i, e.target.value as ImportFieldKey | "")}>
                        <option value="">Don&rsquo;t import</option>
                        <optgroup label="Contact">
                          {IMPORT_FIELDS.filter((f) => f.group === "contact").map((f) => (
                            <option key={f.key} value={f.key}>{f.label}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Lead">
                          {IMPORT_FIELDS.filter((f) => f.group === "lead").map((f) => (
                            <option key={f.key} value={f.key}>{f.label}</option>
                          ))}
                        </optgroup>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(!mappedName || !mappedReach) && (
            <Alert tone="amber">
              {!mappedName ? "Choose the column with the name (Full name, or First name). " : ""}
              {!mappedReach ? "Choose a column for Email, Phone or WhatsApp." : ""}
            </Alert>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-ink">What to create</legend>
              <div className="flex flex-col gap-2 text-[14px]">
                <label className="flex items-start gap-2.5">
                  <input type="radio" name="create" className="mt-1 accent-[#846A43]" checked={!opts.createLeads} onChange={() => setOpts({ ...opts, createLeads: false })} />
                  <span>Contacts only</span>
                </label>
                <label className="flex items-start gap-2.5">
                  <input type="radio" name="create" className="mt-1 accent-[#846A43]" checked={opts.createLeads} onChange={() => setOpts({ ...opts, createLeads: true })} />
                  <span>
                    Contacts, plus a lead for each row
                    <span className="block text-[12px] text-muted">Uses the lead columns you matched (service, budget, value, stage, priority, follow-up).</span>
                  </span>
                </label>
              </div>
              {opts.createLeads && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-[13px] text-ink">
                    <span className="mb-1.5 block font-medium">Service when blank</span>
                    <select className={inputClass} value={opts.defaultService} onChange={(e) => setOpts({ ...opts, defaultService: e.target.value })}>
                      {CRM_SERVICES.map((s) => (
                        <option key={s} value={s}>{SERVICE_LABELS[s]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[13px] text-ink">
                    <span className="mb-1.5 block font-medium">Stage when blank</span>
                    <select className={inputClass} value={opts.defaultLeadStatus} onChange={(e) => setOpts({ ...opts, defaultLeadStatus: e.target.value })}>
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>{LEAD_STATUS_LABELS[s]}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-ink">When someone is already in the CRM (same email or phone)</legend>
              <div className="flex flex-col gap-2 text-[14px]">
                {DUPLICATE_MODES.map((m) => (
                  <label key={m.value} className="flex items-start gap-2.5">
                    <input type="radio" name="dup" className="mt-1 accent-[#846A43]" checked={opts.duplicateMode === m.value} onChange={() => setOpts({ ...opts, duplicateMode: m.value })} />
                    <span>
                      {m.label}
                      <span className="block text-[12px] text-muted">{m.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              <label className="mt-4 block text-[13px] text-ink">
                <span className="mb-1.5 block font-medium">Tag imported contacts</span>
                <input className={inputClass} maxLength={40} value={opts.tag} onChange={(e) => setOpts({ ...opts, tag: e.target.value })} placeholder="Optional" />
                <span className="mt-1 block text-[12px] text-muted">Makes this batch easy to find later in Contacts.</span>
              </label>
            </fieldset>
          </div>

          <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-5">
            <CrmButton variant="ghost" onClick={startOver} disabled={busy}>
              <ArrowLeft size={16} aria-hidden="true" /> Choose another file
            </CrmButton>
            <CrmButton onClick={check} disabled={busy || !mappedName || !mappedReach}>
              {busy ? "Checking every row…" : "Check the data"}
            </CrmButton>
          </div>
        </div>
      )}

      {step === 2 && preview && up && (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {(
              [
                ["Rows in file", preview.total, ""],
                ["New contacts", preview.newContacts, "text-emerald-800"],
                [opts.duplicateMode === "skip" ? "Already in CRM (skip)" : opts.duplicateMode === "fill" ? "Already in CRM (fill in)" : "Already in CRM (update)", preview.existing, "text-sky-800"],
                ["Duplicates in file", preview.inFileDuplicates, preview.inFileDuplicates ? "text-amber-800" : ""],
                ["Rows with problems", preview.invalid, preview.invalid ? "text-red-800" : ""],
              ] as [string, number, string][]
            ).map(([l, v, tone]) => (
              <div key={l} className="rounded-md border border-line px-4 py-3">
                <dt className="text-[12px] text-muted">{l}</dt>
                <dd className={`mt-1 text-[26px] font-light leading-none tabular-nums ${tone || "text-ink"}`}>{nf.format(v)}</dd>
              </div>
            ))}
          </dl>

          <div>
            <h3 className="mb-2 font-sans text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">First rows, as they will be imported</h3>
            <div className="relative overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead className="border-b border-line bg-ivory/60 text-muted">
                  <tr>
                    {["Row", "Name", "Email", "Phone", "Company", ...(opts.createLeads ? ["Service", "Stage"] : []), "Result"].map((h) => (
                      <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {preview.preview.map((r) => (
                    <tr key={r.row}>
                      <td className="px-3 py-2 tabular-nums text-muted">{r.row}</td>
                      <td className="px-3 py-2 text-ink">{r.name || "—"}</td>
                      <td className="px-3 py-2">{r.email || "—"}</td>
                      <td className="px-3 py-2">{r.phone || "—"}</td>
                      <td className="px-3 py-2">{r.company || "—"}</td>
                      {opts.createLeads && <td className="px-3 py-2">{r.service ? SERVICE_LABELS[r.service as keyof typeof SERVICE_LABELS] ?? r.service : "—"}</td>}
                      {opts.createLeads && <td className="px-3 py-2">{r.stage ? LEAD_STATUS_LABELS[r.stage as keyof typeof LEAD_STATUS_LABELS] ?? r.stage : "—"}</td>}
                      <td className="px-3 py-2">
                        <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-medium ${OUTCOME[r.outcome][1]}`}>{OUTCOME[r.outcome][0]}</span>
                        {r.note && <span className="mt-0.5 block text-[12px] text-muted">{r.note}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {preview.issues.length > 0 && (
            <div>
              <h3 className="mb-2 font-sans text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">
                Rows to look at ({nf.format(preview.issuesTotal)})
              </h3>
              <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line text-[13px]">
                {preview.issues.map((p, i) => (
                  <li key={i} className="flex gap-3 px-3 py-2">
                    <span className="w-14 shrink-0 tabular-nums text-muted">Row {p.row}</span>
                    <span className={p.kind === "error" ? "text-red-800" : p.kind === "duplicate" ? "text-amber-800" : "text-ink"}>{p.reason}</span>
                  </li>
                ))}
              </ul>
              {preview.issuesTotal > preview.issues.length && (
                <p className="mt-2 text-[12px] text-muted">Showing the first {preview.issues.length}. The full list is in the report after the import.</p>
              )}
              <p className="mt-2 text-[12px] text-muted">To fix problem rows, correct them in your file and upload it again, or import now and download the report of skipped rows afterwards.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            <CrmButton variant="ghost" onClick={() => setStep(1)} disabled={busy}>
              <ArrowLeft size={16} aria-hidden="true" /> Change matching
            </CrmButton>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[13px] text-muted">
                {nf.format(preview.willImport)} contact{preview.willImport === 1 ? "" : "s"}
                {opts.createLeads ? ` and ${nf.format(preview.leads)} lead${preview.leads === 1 ? "" : "s"}` : ""} will be saved.
              </p>
              <CrmButton onClick={() => run(true)} disabled={busy || preview.willImport === 0}>
                <Upload size={16} aria-hidden="true" /> Import now
              </CrmButton>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-6">
          {!prog?.done ? (
            <div>
              <p className="text-[14px] text-ink" aria-live="polite">
                Importing… {prog ? `${nf.format(prog.processed)} of ${nf.format(prog.total)} rows` : ""}
              </p>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#F3F0EA]" role="progressbar" aria-valuemin={0} aria-valuemax={prog?.total ?? 1} aria-valuenow={prog?.processed ?? 0}>
                <div className="h-full rounded-full bg-[#A47A35] transition-[width] duration-300" style={{ width: `${prog ? (prog.processed / Math.max(1, prog.total)) * 100 : 3}%` }} />
              </div>
              <p className="mt-2 text-[12px] text-muted">Keep this tab open until it finishes. If it is interrupted, you can finish it from the history below.</p>
              {error && !busy && (
                <CrmButton className="mt-4" onClick={() => run(false)}>
                  Try again
                </CrmButton>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <div>
                  <p className="text-[16px] font-medium text-ink">Import finished</p>
                  <p className="text-[14px] text-muted">{up?.fileName}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3 md:grid-cols-6">
                {(
                  [
                    ["New contacts", prog.summary.created],
                    ["Updated", prog.summary.updated],
                    ["No change", prog.summary.unchanged],
                    ["Leads created", prog.summary.leads],
                    ["Skipped", prog.summary.skipped],
                    ["Not imported", prog.summary.failed],
                  ] as [string, number][]
                ).map(([l, v]) => (
                  <div key={l} className="rounded-md border border-line px-4 py-3">
                    <dt className="text-[12px] text-muted">{l}</dt>
                    <dd className="mt-1 text-[24px] font-light leading-none tabular-nums text-ink">{nf.format(v)}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-3">
                <Link href={`/admin/crm/contacts?source=import${opts.tag.trim() ? `&tag=${encodeURIComponent(opts.tag.trim())}` : ""}`} className={btn("primary")}>
                  View imported contacts
                </Link>
                {prog.problems > 0 && up && (
                  <a href={`/api/admin/import/${up.id}/problems?format=xlsx`} className={btn("secondary")}>
                    <Download size={16} aria-hidden="true" /> Report of skipped rows
                  </a>
                )}
                <CrmButton variant="ghost" onClick={startOver}>
                  Import another file
                </CrmButton>
              </div>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
