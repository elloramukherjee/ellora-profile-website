"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, CalendarClock, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { PRIORITIES, PRIORITY_LABELS, REMINDER_OPTIONS } from "@/lib/crm/constants";
import { api } from "@/lib/crm/client";
import { PriorityBadge } from "./badges";
import { Modal } from "./Modal";
import { Alert, CrmButton, Field, formatDate, inputClass } from "./ui";

/** "2026-12-15T10:00" in the browser's time zone, for <input type="datetime-local">. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function tomorrowAt10() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d;
}

export function TaskFormButton({
  contactId,
  leadId,
  defaultTitle = "",
  defaultReminder = 1440,
  variant = "primary",
  label = "Add follow-up",
}: {
  contactId?: string;
  leadId?: string;
  defaultTitle?: string;
  defaultReminder?: number;
  variant?: "primary" | "secondary";
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(defaultTitle);
  const [description, setDescription] = useState("");
  const [due, setDue] = useState(toLocalInput(tomorrowAt10()));
  const [priority, setPriority] = useState("medium");
  const [reminder, setReminder] = useState(defaultReminder);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <CrmButton variant={variant} size="sm" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" /> {label}
      </CrmButton>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="New follow-up" description="Reminders show inside the CRM only. Nothing is sent to the contact.">
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await api("/api/admin/tasks", {
                method: "POST",
                body: { title, description, dueAt: new Date(due).toISOString(), priority, reminderMinutes: reminder, contactId, leadId },
              });
              setOpen(false);
              setTitle(defaultTitle);
              setDescription("");
              router.refresh();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && <Alert tone="red">{error}</Alert>}
          <Field label="What needs to happen?" htmlFor="task-title" required>
            <input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} placeholder="e.g. Send proposal" required minLength={2} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Due" htmlFor="task-due" required>
              <input id="task-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} required />
            </Field>
            <Field label="Priority" htmlFor="task-priority">
              <select id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={inputClass}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Reminder" htmlFor="task-reminder">
            <select id="task-reminder" value={reminder} onChange={(e) => setReminder(Number(e.target.value))} className={inputClass}>
              {REMINDER_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Details" htmlFor="task-desc">
            <textarea id="task-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <CrmButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </CrmButton>
            <CrmButton type="submit" disabled={busy || title.trim().length < 2}>
              {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
              Save follow-up
            </CrmButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export type TaskRow = {
  _id: string;
  title: string;
  description?: string;
  dueAt: string;
  priority: string;
  status: "open" | "done";
  completedAt?: string | null;
  remindAt?: string | null;
  contactId?: { _id: string; name: string; company?: string } | string | null;
  leadId?: { _id: string; number: number; title: string } | string | null;
};

export function TaskItem({ task, overdue = false, showContact = true }: { task: TaskRow; overdue?: boolean; showContact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [due, setDue] = useState(toLocalInput(new Date(task.dueAt)));
  const [error, setError] = useState<string | null>(null);
  const done = task.status === "done";
  const contact = typeof task.contactId === "object" ? task.contactId : null;
  const reminderDue = !done && task.remindAt && new Date(task.remindAt) <= new Date();

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/tasks/${task._id}`, { method: "PATCH", body });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <input
          type="checkbox"
          checked={done}
          disabled={busy}
          onChange={() => patch({ status: done ? "open" : "done" })}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#846A43]"
          aria-label={done ? `Reopen: ${task.title}` : `Mark done: ${task.title}`}
        />
        <div className="min-w-0">
          <p className={`text-[14px] ${done ? "text-muted line-through" : "font-medium text-ink"}`}>{task.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className={`inline-flex items-center gap-1 ${overdue && !done ? "font-medium text-red-800" : ""}`}>
              <CalendarClock size={12} aria-hidden="true" />
              {done ? `Done ${formatDate(task.completedAt, true)}` : `Due ${formatDate(task.dueAt, true)}`}
              {overdue && !done ? " · overdue" : ""}
            </span>
            {reminderDue && (
              <span className="inline-flex items-center gap-1 text-accent-dark">
                <Bell size={12} aria-hidden="true" /> Reminder
              </span>
            )}
            {showContact && contact && (
              <Link href={`/admin/crm/contacts/${contact._id}`} className="text-accent-dark underline-offset-4 hover:underline">
                {contact.name}
                {contact.company ? ` · ${contact.company}` : ""}
              </Link>
            )}
          </p>
          {task.description && <p className="mt-1 whitespace-pre-line text-[13px] text-muted">{task.description}</p>}
          {error && <p className="mt-1 text-[12px] text-red-800" role="alert">{error}</p>}
          {rescheduling && (
            <form
              className="mt-2 flex flex-wrap items-center gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                await patch({ dueAt: new Date(due).toISOString() });
                setRescheduling(false);
              }}
            >
              <label htmlFor={`due-${task._id}`} className="sr-only">
                New due date
              </label>
              <input id={`due-${task._id}`} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputClass} w-auto py-1.5`} />
              <CrmButton type="submit" size="sm" disabled={busy}>
                Save
              </CrmButton>
              <CrmButton variant="ghost" size="sm" onClick={() => setRescheduling(false)}>
                Cancel
              </CrmButton>
            </form>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 pl-8 sm:pl-0">
        <PriorityBadge priority={task.priority} />
        {!done && !rescheduling && (
          <CrmButton variant="ghost" size="sm" onClick={() => setRescheduling(true)}>
            Reschedule
          </CrmButton>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm(`Delete the follow-up "${task.title}"?`)) return;
            setBusy(true);
            try {
              await api(`/api/admin/tasks/${task._id}`, { method: "DELETE" });
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not delete.");
              setBusy(false);
            }
          }}
          className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-red-50 hover:text-red-800"
          aria-label={`Delete follow-up: ${task.title}`}
        >
          {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}
        </button>
      </div>
    </li>
  );
}
