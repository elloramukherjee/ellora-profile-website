"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CalendarClock, GripVertical } from "lucide-react";
import { LEAD_STATUSES, LEAD_STATUS_LABELS, SERVICE_LABELS, label, type LeadStatus } from "@/lib/crm/constants";
import { api } from "@/lib/crm/client";
import { LEAD_STATUS_TONE, PriorityBadge, SourceBadge, formatINR } from "./badges";
import { Alert, formatDate } from "./ui";

export type BoardLead = {
  _id: string;
  number: number;
  title: string;
  name: string;
  company: string;
  service: string;
  source: string;
  priority: string;
  status: LeadStatus;
  value: number;
  nextFollowUp: string | null;
};

const ACCENT: Record<string, string> = {
  blue: "bg-sky-400",
  violet: "bg-violet-400",
  bronze: "bg-accent",
  amber: "bg-amber-400",
  green: "bg-emerald-500",
  red: "bg-red-400",
  neutral: "bg-line",
};

function Card({ lead, onMove, dragging = false }: { lead: BoardLead; onMove?: (to: LeadStatus) => void; dragging?: boolean }) {
  const overdue = lead.nextFollowUp && new Date(lead.nextFollowUp) < new Date() && !["won", "lost"].includes(lead.status);
  return (
    <div className={`rounded-lg border border-line bg-white p-3.5 ${dragging ? "rotate-1 shadow-lift" : "shadow-soft"}`}>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/admin/crm/leads/${lead._id}`} className="min-w-0 text-[14px] font-medium leading-snug text-ink underline-offset-4 hover:text-accent-dark hover:underline">
          {lead.name || lead.title}
        </Link>
        <span className="shrink-0 text-[11px] text-muted">L-{String(lead.number).padStart(4, "0")}</span>
      </div>
      {lead.company && <p className="mt-0.5 truncate text-[12px] text-muted">{lead.company}</p>}
      <p className="mt-2 text-[12px] text-ink">{label(SERVICE_LABELS, lead.service)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <SourceBadge source={lead.source} />
        <PriorityBadge priority={lead.priority} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px]">
        <span className="font-medium tabular-nums text-ink">{formatINR(lead.value)}</span>
        {lead.nextFollowUp && (
          <span className={`inline-flex items-center gap-1 ${overdue ? "font-medium text-red-800" : "text-muted"}`}>
            <CalendarClock size={12} aria-hidden="true" />
            {formatDate(lead.nextFollowUp)}
          </span>
        )}
      </div>
      {onMove && (
        <div className="mt-2">
          <label className="sr-only" htmlFor={`move-${lead._id}`}>
            Move {lead.name || lead.title} to another stage
          </label>
          <select
            id={`move-${lead._id}`}
            value={lead.status}
            onChange={(e) => onMove(e.target.value as LeadStatus)}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full rounded border border-transparent bg-ivory px-2 py-1 text-[12px] text-muted hover:border-line focus:border-accent focus:outline-none"
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === lead.status ? `Stage: ${LEAD_STATUS_LABELS[s]}` : `Move to ${LEAD_STATUS_LABELS[s]}`}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

function DraggableCard({ lead, onMove }: { lead: BoardLead; onMove: (to: LeadStatus) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead._id, data: { status: lead.status } });
  return (
    <li ref={setNodeRef} className={`relative ${isDragging ? "opacity-30" : ""}`}>
      <button
        type="button"
        {...listeners}
        {...attributes}
        className="absolute -left-1 top-3 z-[1] flex h-7 w-5 cursor-grab items-center justify-center rounded text-muted/60 hover:text-ink active:cursor-grabbing"
        aria-label={`Drag ${lead.name || lead.title}`}
      >
        <GripVertical size={14} aria-hidden="true" />
      </button>
      <div className="pl-3">
        <Card lead={lead} onMove={onMove} />
      </div>
    </li>
  );
}

function Column({ status, leads, onMove }: { status: LeadStatus; leads: BoardLead[]; onMove: (id: string, to: LeadStatus) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const total = leads.reduce((s, l) => s + (l.value || 0), 0);
  return (
    <section aria-label={`${LEAD_STATUS_LABELS[status]}: ${leads.length} leads`} className="flex w-[272px] shrink-0 flex-col">
      <header className="mb-3 px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${ACCENT[LEAD_STATUS_TONE[status]]}`} aria-hidden="true" />
          <h2 className="font-sans text-[13px] font-semibold uppercase tracking-[0.08em] text-ink">{LEAD_STATUS_LABELS[status]}</h2>
          <span className="rounded-full bg-ivory px-2 text-[12px] text-muted">{leads.length}</span>
        </div>
        <p className="mt-1 text-[12px] text-muted">{total ? `${formatINR(total)} estimated` : " "}</p>
      </header>
      <ul
        ref={setNodeRef}
        className={`flex min-h-[160px] flex-1 flex-col gap-3 rounded-xl border border-dashed p-2 transition-colors ${
          isOver ? "border-accent bg-[#F8F4EE]" : "border-transparent bg-ivory/70"
        }`}
      >
        {leads.map((l) => (
          <DraggableCard key={l._id} lead={l} onMove={(to) => onMove(l._id, to)} />
        ))}
        {leads.length === 0 && <li className="px-2 py-6 text-center text-[12px] text-muted">Drop leads here</li>}
      </ul>
    </section>
  );
}

export function PipelineBoard({ initial }: { initial: BoardLead[] }) {
  const router = useRouter();
  const [leads, setLeads] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));

  async function move(id: string, to: LeadStatus) {
    const lead = leads.find((l) => l._id === id);
    if (!lead || lead.status === to) return;
    const from = lead.status;
    setError(null);
    setLeads((ls) => ls.map((l) => (l._id === id ? { ...l, status: to } : l)));
    try {
      await api(`/api/admin/leads/${id}/status`, { method: "POST", body: { status: to } });
      setNotice(`${lead.name || lead.title} moved to ${LEAD_STATUS_LABELS[to]}.`);
      router.refresh();
    } catch (e) {
      setLeads((ls) => ls.map((l) => (l._id === id ? { ...l, status: from } : l)));
      setError(e instanceof Error ? e.message : "Could not move the lead.");
    }
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    if (e.over) move(String(e.active.id), e.over.id as LeadStatus);
  }

  const active = leads.find((l) => l._id === activeId);

  return (
    <>
      {error && (
        <div className="mb-4">
          <Alert tone="red">{error}</Alert>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {notice}
      </p>
      <DndContext sensors={sensors} onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          <div className="flex gap-4">
            {LEAD_STATUSES.map((s) => (
              <Column key={s} status={s} leads={leads.filter((l) => l.status === s)} onMove={move} />
            ))}
          </div>
        </div>
        <DragOverlay dropAnimation={null}>{active ? <div className="w-[256px]"><Card lead={active} dragging /></div> : null}</DragOverlay>
      </DndContext>
    </>
  );
}
