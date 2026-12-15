/**
 * CRM fields a spreadsheet column can be mapped to (shared by the browser wizard and the server).
 * `match` lists header words that are recognised automatically (compared lower-case, without
 * spaces, dots, dashes or underscores).
 */
export const IMPORT_FIELDS = [
  { key: "name", label: "Full name", group: "contact", match: ["name", "fullname", "contactname", "customername", "clientname", "leadname", "person"] },
  { key: "firstName", label: "First name", group: "contact", match: ["firstname", "first", "givenname", "fname"] },
  { key: "lastName", label: "Last name", group: "contact", match: ["lastname", "last", "surname", "familyname", "lname"] },
  { key: "email", label: "Email", group: "contact", match: ["email", "emailaddress", "emailid", "mail", "e-mail"] },
  { key: "phone", label: "Phone", group: "contact", match: ["phone", "phonenumber", "mobile", "mobilenumber", "mobileno", "phoneno", "contactnumber", "contactno", "telephone", "tel", "cell"] },
  { key: "whatsapp", label: "WhatsApp", group: "contact", match: ["whatsapp", "whatsappnumber", "whatsappno", "wa"] },
  { key: "company", label: "Company", group: "contact", match: ["company", "companyname", "organisation", "organization", "business", "businessname", "firm"] },
  { key: "website", label: "Website", group: "contact", match: ["website", "web", "url", "site", "websiteurl"] },
  { key: "industry", label: "Industry", group: "contact", match: ["industry", "sector", "businesstype", "category"] },
  { key: "location", label: "Location / city", group: "contact", match: ["location", "city", "address", "town", "place", "state", "region"] },
  { key: "tags", label: "Tags", group: "contact", match: ["tags", "tag", "labels", "label"] },
  { key: "notes", label: "Contact notes", group: "contact", match: ["notes", "note", "remarks", "comments", "comment", "description"] },
  { key: "contactStatus", label: "Contact status", group: "contact", match: ["contactstatus", "customerstatus", "type"] },
  { key: "service", label: "Interested service", group: "lead", match: ["service", "services", "interestedservice", "interest", "requirement", "product"] },
  { key: "budget", label: "Budget", group: "lead", match: ["budget", "estimatedbudget", "budgetrange"] },
  { key: "value", label: "Lead value (₹)", group: "lead", match: ["value", "leadvalue", "dealvalue", "amount", "dealsize", "estimatedvalue", "price"] },
  { key: "leadStatus", label: "Lead stage", group: "lead", match: ["status", "leadstatus", "stage", "leadstage", "pipelinestage"] },
  { key: "priority", label: "Priority", group: "lead", match: ["priority"] },
  { key: "nextFollowUp", label: "Next follow-up date", group: "lead", match: ["nextfollowup", "followup", "followupdate", "nextfollowupdate", "nextaction", "nextactiondate"] },
  { key: "leadTitle", label: "Lead name / title", group: "lead", match: ["leadtitle", "opportunity", "dealname", "deal", "project", "projectname"] },
] as const;

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]["key"];
export const IMPORT_FIELD_KEYS = IMPORT_FIELDS.map((f) => f.key) as unknown as readonly [ImportFieldKey, ...ImportFieldKey[]];

export const DUPLICATE_MODES = [
  { value: "skip", label: "Skip them", hint: "Existing contacts are left exactly as they are." },
  { value: "fill", label: "Fill in missing details", hint: "Only empty fields on the existing contact are filled. Nothing is overwritten." },
  { value: "overwrite", label: "Update them", hint: "Values from the file replace the existing contact's details." },
] as const;
export type DuplicateMode = (typeof DUPLICATE_MODES)[number]["value"];

/** Import limits (also shown to the user). */
export const IMPORT_LIMITS = { maxBytes: 5 * 1024 * 1024, maxRows: 5000, maxColumns: 40, maxCell: 1000 };

const squash = (s: string) => s.toLowerCase().replace(/[\s._\-/()#:]+/g, "");

/** Suggests a CRM field for each column, from its header text. Each field is used at most once. */
export function suggestMapping(headers: string[]): (ImportFieldKey | "")[] {
  const used = new Set<string>();
  return headers.map((h) => {
    const k = squash(h);
    if (!k) return "";
    const f =
      IMPORT_FIELDS.find((x) => !used.has(x.key) && (x.match as readonly string[]).includes(k)) ??
      IMPORT_FIELDS.find((x) => !used.has(x.key) && (x.match as readonly string[]).some((m) => m.length > 3 && k.includes(m)));
    if (!f) return "";
    used.add(f.key);
    return f.key;
  });
}
