import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CircleCheck,
  FileSpreadsheet,
  Globe,
  Mail,
  MessageCircle,
  Pencil,
  RefreshCw,
  Sparkles,
  StickyNote,
  Target,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { ACTIVITY_LABELS, LEAD_STATUS_LABELS, label, type ActivityType } from "@/lib/crm/constants";
import { formatDate } from "./ui";

const ICONS: Partial<Record<ActivityType, LucideIcon>> = {
  "contact.created": UserPlus,
  "contact.updated": Pencil,
  "contact.imported": FileSpreadsheet,
  "note.added": StickyNote,
  "lead.created": Target,
  "lead.updated": Pencil,
  "lead.status_changed": RefreshCw,
  "lead.converted": Sparkles,
  "task.created": CalendarClock,
  "task.completed": CircleCheck,
  "task.reopened": CalendarClock,
  "task.rescheduled": CalendarClock,
  "booking.submitted": Globe,
  "gmail.received": Mail,
  "gmail.imported": Mail,
  "whatsapp.received": MessageCircle,
  "whatsapp.sent": MessageCircle,
};

export type ActivityItem = {
  _id: string;
  type: string;
  source?: string;
  description?: string;
  createdAt: string;
  meta?: { from?: string; to?: string };
  leadId?: string | null;
  contactId?: string | null;
  actor?: string;
};

export function Timeline({ items, showContactLinks = false, empty = "Nothing has happened here yet." }: { items: ActivityItem[]; showContactLinks?: boolean; empty?: string }) {
  if (!items.length) return <p className="py-6 text-center text-[14px] text-muted">{empty}</p>;
  return (
    <ol className="relative flex flex-col">
      {items.map((a, i) => {
        const Icon = ICONS[a.type as ActivityType] ?? StickyNote;
        const isNote = a.type === "note.added";
        return (
          <li key={a._id} className="relative flex gap-3 pb-5">
            {i < items.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-line" aria-hidden="true" />}
            <span className="relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-accent-dark">
              <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-[14px] font-medium text-ink">{label(ACTIVITY_LABELS, a.type)}</p>
                <time className="text-[12px] text-muted" dateTime={a.createdAt}>
                  {formatDate(a.createdAt, true)}
                </time>
              </div>
              {a.type === "lead.status_changed" && a.meta?.from && a.meta?.to ? (
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                  {label(LEAD_STATUS_LABELS, a.meta.from)} <ArrowRight size={12} aria-label="to" /> <span className="text-ink">{label(LEAD_STATUS_LABELS, a.meta.to)}</span>
                </p>
              ) : null}
              {a.description && (
                <p className={`mt-0.5 whitespace-pre-line break-words text-[13px] leading-relaxed ${isNote ? "rounded-md bg-ivory px-3 py-2 text-ink" : "text-muted"}`}>
                  {a.description}
                </p>
              )}
              {showContactLinks && a.contactId && (
                <Link href={`/admin/crm/contacts/${a.contactId}`} className="mt-1 inline-block text-[12px] text-accent-dark underline-offset-4 hover:underline">
                  Open contact
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
