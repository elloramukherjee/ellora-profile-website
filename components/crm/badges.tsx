import { Globe, Mail, MessageCircle, FileSpreadsheet, UserPlus } from "lucide-react";
import {
  CONTACT_STATUS_LABELS,
  LEAD_STATUS_LABELS,
  PRIORITY_LABELS,
  SOURCE_LABELS,
  label,
  type ContactStatus,
  type LeadSource,
  type LeadStatus,
  type Priority,
} from "@/lib/crm/constants";
import { Badge, type Tone } from "./ui";

const SOURCE_ICON = { website: Globe, gmail: Mail, whatsapp: MessageCircle, import: FileSpreadsheet, manual: UserPlus };

export function SourceBadge({ source }: { source: string }) {
  const Icon = SOURCE_ICON[source as LeadSource] ?? UserPlus;
  return (
    <Badge tone="neutral">
      <Icon size={12} aria-hidden="true" />
      {label(SOURCE_LABELS, source)}
    </Badge>
  );
}

export const LEAD_STATUS_TONE: Record<LeadStatus, Tone> = {
  new: "blue",
  contacted: "violet",
  qualified: "bronze",
  proposal: "amber",
  negotiation: "amber",
  won: "green",
  lost: "red",
};

export function LeadStatusBadge({ status }: { status: string }) {
  return <Badge tone={LEAD_STATUS_TONE[status as LeadStatus] ?? "neutral"}>{label(LEAD_STATUS_LABELS, status)}</Badge>;
}

const PRIORITY_TONE: Record<Priority, Tone> = { high: "red", medium: "amber", low: "neutral" };

export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge tone={PRIORITY_TONE[priority as Priority] ?? "neutral"}>{label(PRIORITY_LABELS, priority)}</Badge>;
}

const CONTACT_TONE: Record<ContactStatus, Tone> = {
  prospect: "neutral",
  active: "bronze",
  customer: "green",
  inactive: "neutral",
  "do-not-contact": "red",
};

export function ContactStatusBadge({ status }: { status: string }) {
  return <Badge tone={CONTACT_TONE[status as ContactStatus] ?? "neutral"}>{label(CONTACT_STATUS_LABELS, status)}</Badge>;
}

export function formatINR(n: number | null | undefined) {
  if (!n) return "—";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}
