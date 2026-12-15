import "server-only";
import { ZodError } from "zod";
import {
  CONTACT_STATUSES,
  CONTACT_STATUS_LABELS,
  CRM_SERVICES,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  PRIORITIES,
  SERVICE_LABELS,
  type CrmService,
  type LeadStatus,
  type Priority,
} from "@/lib/crm/constants";
import { contactInput, leadFields, type ContactInput } from "@/lib/crm/schemas";
import type { ImportFieldKey } from "./fields";

export type Mapping = Partial<Record<ImportFieldKey, number>>; // field -> column index

export interface ImportOptions {
  createLeads: boolean;
  duplicateMode: "skip" | "fill" | "overwrite";
  defaultService: CrmService;
  defaultLeadStatus: LeadStatus;
  tag: string;
}

export interface BuiltRow {
  contact?: ContactInput;
  lead?: { title: string; service: CrmService; budget: string; value: number; priority: Priority; status: LeadStatus; nextFollowUp: Date | null; notes: string };
  error?: string;
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function matchFrom<T extends string>(raw: string, values: readonly T[], labels: Record<T, string>, extra: [RegExp, T][] = []): T | null {
  const k = squash(raw);
  if (!k) return null;
  for (const v of values) if (squash(v) === k || squash(labels[v]) === k) return v;
  for (const [rx, v] of extra) if (rx.test(raw.toLowerCase())) return v;
  return null;
}

export function parseService(raw: string): CrmService | null {
  return matchFrom(raw, CRM_SERVICES, SERVICE_LABELS, [
    [/rag|knowledge|document|pdf/, "rag-knowledge-agents"],
    [/whats ?app|chat ?bot|chatbot|\bai\b|agent|assistant/, "ai-agents"],
    [/crm/, "crm-solutions"],
    [/automat|n8n|workflow|zapier|integration/, "business-automation"],
    [/web|site|landing|app|e-?commerce|portal|dashboard/, "web-development"],
  ]);
}

export function parseLeadStatus(raw: string): LeadStatus | null {
  return matchFrom(raw, LEAD_STATUSES, LEAD_STATUS_LABELS, [
    [/proposal|quote|quotation/, "proposal"],
    [/negotiat/, "negotiation"],
    [/won|closed ?won|converted|customer|signed/, "won"],
    [/lost|closed ?lost|rejected|dead|not interested/, "lost"],
    [/qualif/, "qualified"],
    [/contacted|called|reached|in progress|follow/, "contacted"],
    [/new|open|fresh/, "new"],
  ]);
}

function parsePriority(raw: string): Priority | null {
  const k = raw.trim().toLowerCase();
  if (!k) return null;
  if (/^(high|urgent|hot|h|p1|1)$/.test(k)) return "high";
  if (/^(medium|med|normal|warm|m|p2|2)$/.test(k)) return "medium";
  if (/^(low|cold|l|p3|3)$/.test(k)) return "low";
  return (PRIORITIES as readonly string[]).includes(k) ? (k as Priority) : null;
}

function parseContactStatus(raw: string) {
  return matchFrom(raw, CONTACT_STATUSES, CONTACT_STATUS_LABELS, [
    [/customer|client/, "customer"],
    [/do ?not|dnd|unsubscribe/, "do-not-contact"],
    [/inactive|dormant/, "inactive"],
    [/active|lead/, "active"],
    [/prospect/, "prospect"],
  ]);
}

/** ₹1,50,000 · 150000 · 1.5 lakh · 2L · 50k · 1 crore → rupees. */
export function parseMoney(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/₹|rs\.?|inr|\/-|,|\s/g, "");
  if (!s) return 0;
  const m = s.match(/^(\d+(?:\.\d+)?)(k|thousand|l|lac|lakh|lakhs|cr|crore|crores|m|mn|million)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const mult = { k: 1e3, thousand: 1e3, l: 1e5, lac: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, m: 1e6, mn: 1e6, million: 1e6 }[m[2] ?? ""] ?? 1;
  return Math.round(n * mult);
}

/** yyyy-mm-dd, or Indian-style dd/mm/yyyy, dd-mm-yyyy, dd.mm.yy → a date at 10:00 India time. */
export function parseDay(raw: string): Date | null | "invalid" {
  const s = raw.trim();
  if (!s) return null;
  let y: number, mo: number, d: number;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) [d, mo, y] = [+m[1], +m[2], m[3].length === 2 ? 2000 + +m[3] : +m[3]];
  else {
    const t = Date.parse(s); // e.g. "16 Dec 2026"
    if (Number.isNaN(t)) return "invalid";
    const dt = new Date(t);
    [y, mo, d] = [dt.getFullYear(), dt.getMonth() + 1, dt.getDate()];
  }
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const date = new Date(`${iso}T10:00:00+05:30`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return "invalid";
  return date;
}

function firstIssue(err: unknown) {
  if (err instanceof ZodError) {
    const i = err.issues[0];
    const field = String(i.path.at(-1) ?? "");
    const nice: Record<string, string> = { name: "Name", email: "Email", phone: "Phone", whatsapp: "WhatsApp", website: "Website", tags: "Tags", company: "Company", notes: "Notes", location: "Location", industry: "Industry" };
    return `${nice[field] ? `${nice[field]}: ` : ""}${i.message}`;
  }
  return "Could not read this row.";
}

/** Turns one spreadsheet row into a validated contact (and lead), or an error message. */
export function buildRow(row: string[], mapping: Mapping, opts: ImportOptions): BuiltRow {
  const get = (k: ImportFieldKey) => {
    const i = mapping[k];
    return i === undefined || i < 0 ? "" : (row[i] ?? "").trim();
  };

  const name = get("name") || [get("firstName"), get("lastName")].filter(Boolean).join(" ");
  if (!name) return { error: "Name is missing." };

  const statusRaw = get("contactStatus");
  const contactStatus = statusRaw ? parseContactStatus(statusRaw) : null;
  if (statusRaw && !contactStatus) return { error: `Contact status "${statusRaw}" is not recognised.` };

  const serviceRaw = get("service");
  const service = serviceRaw ? parseService(serviceRaw) ?? "other" : opts.defaultService;

  const tags = get("tags").split(/[;,|]/).map((t) => t.trim()).filter(Boolean);
  if (opts.tag.trim()) tags.push(opts.tag.trim());

  let website = get("website");
  if (website && !/^https?:\/\//i.test(website) && !/\./.test(website)) website = "";

  let contact: ContactInput;
  try {
    contact = contactInput.parse({
      name,
      email: get("email"),
      phone: get("phone"),
      whatsapp: get("whatsapp"),
      company: get("company"),
      website,
      industry: get("industry"),
      location: get("location"),
      source: "import",
      services: service !== "other" ? [service] : [],
      status: contactStatus ?? "prospect",
      tags,
      notes: get("notes"),
    });
  } catch (err) {
    return { error: firstIssue(err) };
  }

  if (!opts.createLeads) return { contact };

  const valueRaw = get("value");
  const value = parseMoney(valueRaw);
  if (value === null) return { error: `Lead value "${valueRaw}" is not a number.` };

  const leadStatusRaw = get("leadStatus");
  const status = leadStatusRaw ? parseLeadStatus(leadStatusRaw) : opts.defaultLeadStatus;
  if (!status) return { error: `Lead stage "${leadStatusRaw}" is not recognised. Use New, Contacted, Qualified, Proposal Sent, Negotiation, Won or Lost.` };

  const priorityRaw = get("priority");
  const priority = priorityRaw ? parsePriority(priorityRaw) : "medium";
  if (!priority) return { error: `Priority "${priorityRaw}" is not recognised. Use High, Medium or Low.` };

  const followRaw = get("nextFollowUp");
  const nextFollowUp = parseDay(followRaw);
  if (nextFollowUp === "invalid") return { error: `Follow-up date "${followRaw}" is not a date. Use a format like 2027-01-31 or 31/01/2027.` };

  try {
    const lead = leadFields.parse({ title: get("leadTitle"), service, source: "import", budget: get("budget"), value, priority, status, notes: get("notes") });
    return { contact, lead: { ...lead, title: lead.title, budget: lead.budget, notes: lead.notes, nextFollowUp } };
  } catch (err) {
    return { error: firstIssue(err) };
  }
}
