/**
 * Shared CRM vocabularies (used by models, validation, API and UI).
 */
import { SERVICE_SLUGS } from "@/types";

export const LEAD_SOURCES = ["website", "gmail", "whatsapp", "import", "manual"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];
export const SOURCE_LABELS: Record<LeadSource, string> = {
  website: "Website",
  gmail: "Gmail",
  whatsapp: "WhatsApp",
  import: "Excel Import",
  manual: "Manual Entry",
};

export const CRM_SERVICES = SERVICE_SLUGS; // the website list already ends with "other"
export type CrmService = (typeof CRM_SERVICES)[number];
export const SERVICE_LABELS: Record<CrmService, string> = {
  "web-development": "Website Development",
  "crm-solutions": "CRM Solutions",
  "ai-agents": "AI Chat & WhatsApp Agents",
  "rag-knowledge-agents": "RAG Knowledge Agents",
  "business-automation": "Business Automation",
  other: "Other",
};

export const CONTACT_STATUSES = ["prospect", "active", "customer", "inactive", "do-not-contact"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export const CONTACT_STATUS_LABELS: Record<ContactStatus, string> = {
  prospect: "Prospect",
  active: "Active lead",
  customer: "Customer",
  inactive: "Inactive",
  "do-not-contact": "Do not contact",
};

export const LEAD_STATUSES = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal: "Proposal Sent",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
export const OPEN_LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "proposal", "negotiation"];

export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };

export const BUDGETS = [
  "Not sure yet",
  "Under ₹25,000",
  "₹25,000 – ₹75,000",
  "₹75,000 – ₹2,00,000",
  "Above ₹2,00,000",
] as const;

export const ACTIVITY_TYPES = [
  "contact.created",
  "contact.updated",
  "contact.imported",
  "note.added",
  "lead.created",
  "lead.updated",
  "lead.status_changed",
  "lead.converted",
  "task.created",
  "task.completed",
  "task.reopened",
  "task.rescheduled",
  "booking.submitted",
  "booking.status_changed",
  "booking.deleted",
  "gmail.received",
  "gmail.imported",
  "gmail.sent",
  "whatsapp.received",
  "whatsapp.sent",
  "whatsapp.imported",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  "contact.created": "Contact created",
  "contact.updated": "Contact updated",
  "contact.imported": "Imported from spreadsheet",
  "note.added": "Note added",
  "lead.created": "Lead created",
  "lead.updated": "Lead updated",
  "lead.status_changed": "Lead status changed",
  "lead.converted": "Converted to customer",
  "task.created": "Follow-up created",
  "task.completed": "Follow-up completed",
  "task.reopened": "Follow-up reopened",
  "task.rescheduled": "Follow-up rescheduled",
  "booking.submitted": "Discovery call requested",
  "booking.status_changed": "Discovery call status changed",
  "booking.deleted": "Discovery call request deleted",
  "gmail.received": "Email received",
  "gmail.imported": "Email added to the CRM",
  "gmail.sent": "Email sent",
  "whatsapp.received": "WhatsApp message received",
  "whatsapp.sent": "WhatsApp reply sent",
  "whatsapp.imported": "WhatsApp chat added to the CRM",
};

/** How Gemini sorts an incoming email or message. */
export const AI_CATEGORIES = ["lead", "client", "support", "vendor", "job", "newsletter", "spam", "personal", "other"] as const;
export type AiCategory = (typeof AI_CATEGORIES)[number];
export const AI_CATEGORY_LABELS: Record<AiCategory, string> = {
  lead: "Enquiry",
  client: "Client",
  support: "Support",
  vendor: "Sales pitch",
  job: "Job / recruiter",
  newsletter: "Newsletter",
  spam: "Spam",
  personal: "Personal",
  other: "Other",
};

/** Reminder choices for follow-ups (minutes before the due time). */
export const REMINDER_OPTIONS = [
  { value: 0, label: "No reminder" },
  { value: 60, label: "1 hour before" },
  { value: 24 * 60, label: "1 day before" },
  { value: 3 * 24 * 60, label: "3 days before" },
] as const;

export function label<T extends string>(map: Record<T, string>, key: string | null | undefined): string {
  return (key && (map as Record<string, string>)[key]) || key || "—";
}
