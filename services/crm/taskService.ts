import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import type { Priority } from "@/lib/crm/constants";
import { Task, type TaskDoc } from "@/models/crm/Task";
import { Lead } from "@/models/crm/Lead";
import { logActivity } from "./activityService";

/** India has no daylight saving, so a fixed +05:30 offset gives correct day boundaries. */
const IST_OFFSET_MS = 330 * 60 * 1000;
export function istDayRange(d = new Date()) {
  const local = new Date(d.getTime() + IST_OFFSET_MS);
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 24 * 3600 * 1000 - 1) };
}

const remindAt = (dueAt: Date, minutes: number) => (minutes > 0 ? new Date(dueAt.getTime() - minutes * 60_000) : null);

export interface NewTask {
  title: string;
  description?: string;
  contactId?: string | Types.ObjectId | null;
  leadId?: string | Types.ObjectId | null;
  dueAt: Date;
  priority?: Priority;
  reminderMinutes?: number;
  sourceRef?: { kind: string; id: string };
}

export async function createTask(input: NewTask, actor?: string, source: "manual" | "website" | "system" = "manual") {
  await connectToDatabase();
  let contactId = input.contactId ? new Types.ObjectId(String(input.contactId)) : null;
  const leadId = input.leadId ? new Types.ObjectId(String(input.leadId)) : null;
  if (leadId && !contactId) contactId = (await Lead.findById(leadId).select("contactId").lean())?.contactId ?? null;

  const task = await Task.create({
    ...input,
    contactId,
    leadId,
    remindAt: remindAt(input.dueAt, input.reminderMinutes ?? 0),
  });
  await logActivity({
    type: "task.created",
    contactId,
    leadId,
    source,
    description: input.title,
    ref: { kind: "task", id: task._id.toString() },
    actor,
  });
  if (leadId) await refreshLeadFollowUp(leadId);
  return task;
}

/** A lead's "next follow-up" is the earliest open follow-up attached to it. */
export async function refreshLeadFollowUp(leadId: Types.ObjectId | string) {
  const next = await Task.findOne({ leadId, status: "open" }).sort({ dueAt: 1 }).select("dueAt").lean();
  await Lead.updateOne({ _id: leadId }, { $set: { nextFollowUp: next?.dueAt ?? null } });
}

export async function updateTask(
  id: string,
  patch: Partial<Pick<TaskDoc, "title" | "description" | "dueAt" | "priority" | "reminderMinutes" | "status">>,
  actor?: string,
) {
  await connectToDatabase();
  const task = await Task.findById(id);
  if (!task) throw new HttpError(404, "Follow-up not found.");
  const before = { status: task.status, dueAt: task.dueAt };

  if (patch.title !== undefined) task.title = patch.title;
  if (patch.description !== undefined) task.description = patch.description;
  if (patch.priority !== undefined) task.priority = patch.priority;
  if (patch.dueAt !== undefined) task.dueAt = patch.dueAt;
  if (patch.reminderMinutes !== undefined) task.reminderMinutes = patch.reminderMinutes;
  if (patch.status !== undefined) {
    task.status = patch.status;
    task.completedAt = patch.status === "done" ? new Date() : null;
  }
  task.remindAt = task.status === "open" ? remindAt(task.dueAt, task.reminderMinutes ?? 0) : null;
  await task.save();

  const base = { contactId: task.contactId, leadId: task.leadId, ref: { kind: "task", id }, actor, description: task.title };
  if (before.status !== task.status) {
    await logActivity({ ...base, type: task.status === "done" ? "task.completed" : "task.reopened" });
  }
  if (patch.dueAt && before.dueAt.getTime() !== task.dueAt.getTime()) {
    await logActivity({
      ...base,
      type: "task.rescheduled",
      meta: { from: before.dueAt.toISOString(), to: task.dueAt.toISOString() },
    });
  }
  if (task.leadId) await refreshLeadFollowUp(task.leadId);
  return task.toObject();
}

export async function deleteTask(id: string) {
  await connectToDatabase();
  const task = await Task.findByIdAndDelete(id).lean();
  if (!task) throw new HttpError(404, "Follow-up not found.");
  if (task.leadId) await refreshLeadFollowUp(task.leadId);
}

export type TaskView = "overdue" | "today" | "upcoming" | "completed";

export async function listTasks(view: TaskView, extra: { contactId?: string; leadId?: string; limit?: number } = {}) {
  await connectToDatabase();
  const { start, end } = istDayRange();
  const filter: Record<string, unknown> = {};
  if (extra.contactId) filter.contactId = new Types.ObjectId(extra.contactId);
  if (extra.leadId) filter.leadId = new Types.ObjectId(extra.leadId);
  let sort: Record<string, 1 | -1> = { dueAt: 1 };
  if (view === "overdue") Object.assign(filter, { status: "open", dueAt: { $lt: start } });
  if (view === "today") Object.assign(filter, { status: "open", dueAt: { $gte: start, $lte: end } });
  if (view === "upcoming") Object.assign(filter, { status: "open", dueAt: { $gt: end } });
  if (view === "completed") {
    Object.assign(filter, { status: "done" });
    sort = { completedAt: -1 };
  }
  return Task.find(filter)
    .sort(sort)
    .limit(extra.limit ?? 100)
    .populate("contactId", "name company")
    .populate("leadId", "number title")
    .lean();
}

/** Open follow-ups whose reminder time has passed (shown as reminders inside the CRM only). */
export async function dueReminders() {
  await connectToDatabase();
  return Task.find({ status: "open", remindAt: { $lte: new Date() } })
    .sort({ dueAt: 1 })
    .limit(20)
    .populate("contactId", "name")
    .lean();
}
