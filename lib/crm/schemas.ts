import { z } from "zod";
import {
  CONTACT_STATUSES,
  CRM_SERVICES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PRIORITIES,
} from "./constants";
import { IMPORT_FIELD_KEYS, IMPORT_LIMITS } from "./import/fields";

const text = (max: number) => z.string().trim().max(max, `Please keep this under ${max} characters`);
const optText = (max: number) => text(max).optional().default("");

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[+()\d\s.-]*$/, "Use digits, spaces, +, - or brackets only")
  .optional()
  .default("");

const optionalDate = z
  .union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? new Date(v) : null));

export const contactInput = z
  .object({
    name: text(120).min(2, "Please enter a name"),
    email: z.union([z.string().trim().toLowerCase().email("Please enter a valid email").max(254), z.literal("")]).optional().default(""),
    phone,
    whatsapp: phone,
    company: optText(120),
    website: z
      .union([z.string().trim().max(200).regex(/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i, "Please enter a valid website"), z.literal("")])
      .optional()
      .default(""),
    industry: optText(80),
    location: optText(120),
    source: z.enum(LEAD_SOURCES).optional().default("manual"),
    services: z.array(z.enum(CRM_SERVICES)).max(6).optional().default([]),
    status: z.enum(CONTACT_STATUSES).optional().default("prospect"),
    tags: z
      .array(text(40).min(1))
      .max(20, "At most 20 tags")
      .optional()
      .default([])
      .transform((tags) => [...new Set(tags.map((t) => t.trim()).filter(Boolean))]),
    notes: optText(5000),
  })
  .refine((c) => c.email || c.phone || c.whatsapp, {
    message: "Add an email, phone or WhatsApp number",
    path: ["email"],
  });
export type ContactInput = z.infer<typeof contactInput>;

export const contactCreate = z.object({
  contact: contactInput,
  /** Create even if a matching contact exists (the admin confirmed it is a different person). */
  allowDuplicate: z.boolean().optional().default(false),
});

export const leadFields = z.object({
  title: optText(160),
  service: z.enum(CRM_SERVICES).optional().default("other"),
  source: z.enum(LEAD_SOURCES).optional().default("manual"),
  budget: optText(60),
  value: z.coerce.number().min(0, "Must be 0 or more").max(1e10).optional().default(0),
  priority: z.enum(PRIORITIES).optional().default("medium"),
  status: z.enum(LEAD_STATUSES).optional().default("new"),
  nextFollowUp: optionalDate,
  notes: optText(5000),
});

export const leadCreate = leadFields.extend({
  contactId: objectId.optional(),
  newContact: contactInput.optional(),
}).refine((l) => l.contactId || l.newContact, { message: "Choose a contact or add a new one", path: ["contactId"] });
export type LeadCreate = z.infer<typeof leadCreate>;

export const leadUpdate = leadFields.partial().extend({ lostReason: optText(300) });

export const leadStatusChange = z.object({
  status: z.enum(LEAD_STATUSES),
  lostReason: optText(300),
});

export const noteInput = z.object({ text: text(2000).min(1, "Write a note first") });

export const taskInput = z.object({
  title: text(160).min(2, "Please enter a title"),
  description: optText(2000),
  contactId: objectId.optional().nullable(),
  leadId: objectId.optional().nullable(),
  dueAt: z.string().datetime({ offset: true }).transform((v) => new Date(v)),
  priority: z.enum(PRIORITIES).optional().default("medium"),
  reminderMinutes: z.coerce.number().int().min(0).max(60 * 24 * 30).optional().default(0),
});

export const importSetup = z.object({
  mapping: z.record(z.enum(IMPORT_FIELD_KEYS), z.number().int().min(0).max(IMPORT_LIMITS.maxColumns - 1)),
  options: z.object({
    createLeads: z.boolean(),
    duplicateMode: z.enum(["skip", "fill", "overwrite"]),
    defaultService: z.enum(CRM_SERVICES).optional().default("other"),
    defaultLeadStatus: z.enum(LEAD_STATUSES).optional().default("new"),
    tag: text(40).optional().default(""),
  }),
});
export const importBatch = z.object({ start: importSetup.optional() });

/** Adding an email's sender to the CRM: the contact, and optionally a lead. */
export const gmailConvert = z.object({
  contact: contactInput,
  lead: leadFields.omit({ source: true }).nullable().optional().default(null),
});

export const gmailAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ignore") }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("classify") }),
  z.object({ action: z.literal("link"), contactId: objectId }),
]);

const waNumber = z.string().trim().regex(/^\+\d{7,15}$/, "Invalid WhatsApp number");

/** A WhatsApp reply. `approved` is the admin's explicit confirmation; nothing is sent without it. */
export const whatsappReply = z.object({
  to: waNumber,
  text: z.string().trim().min(1, "Write a reply first").max(4096, "WhatsApp messages can be at most 4,096 characters"),
  approved: z.literal(true, { errorMap: () => ({ message: "Please confirm the reply before sending." }) }),
});
export const whatsappSuggest = z.object({ to: waNumber });

export const BOOKING_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"] as const;
export const discoveryCallUpdate = z.object({ status: z.enum(BOOKING_STATUSES) });

export const taskUpdate = z.object({
  title: text(160).min(2).optional(),
  description: text(2000).optional(),
  dueAt: z.string().datetime({ offset: true }).transform((v) => new Date(v)).optional(),
  priority: z.enum(PRIORITIES).optional(),
  reminderMinutes: z.coerce.number().int().min(0).max(60 * 24 * 30).optional(),
  status: z.enum(["open", "done"]).optional(),
});

export const settingsUpdate = z.object({
  duplicateMatchEmail: z.boolean().optional(),
  duplicateMatchPhone: z.boolean().optional(),
  defaultReminderMinutes: z.coerce.number().int().min(0).max(60 * 24 * 30).optional(),
  websiteFollowUpDays: z.coerce.number().int().min(0).max(14).optional(),
});
