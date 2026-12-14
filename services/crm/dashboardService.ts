import "server-only";
import { connectToDatabase } from "@/lib/mongodb";
import {
  CRM_SERVICES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  OPEN_LEAD_STATUSES,
  SERVICE_LABELS,
  SOURCE_LABELS,
  LEAD_STATUS_LABELS,
} from "@/lib/crm/constants";
import { Contact } from "@/models/crm/Contact";
import { Lead } from "@/models/crm/Lead";
import { Task } from "@/models/crm/Task";
import { Activity } from "@/models/crm/Activity";
import { istDayRange } from "./taskService";

/** All figures below are counted from the database on every request: nothing is estimated or sampled. */
const TZ = "Asia/Kolkata";

export interface DateRange {
  from?: Date;
  to?: Date;
}

function createdIn(r: DateRange) {
  const c: Record<string, Date> = {};
  if (r.from) c.$gte = r.from;
  if (r.to) c.$lte = r.to;
  return Object.keys(c).length ? { createdAt: c } : {};
}

async function groupCount(field: string, match: Record<string, unknown>) {
  const rows = await Lead.aggregate<{ _id: string; count: number; value: number }>([
    { $match: match },
    { $group: { _id: `$${field}`, count: { $sum: 1 }, value: { $sum: "$value" } } },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}

/** Leads per calendar month (India time) for the last `months` months, zero-filled. */
export async function monthlyLeads(months = 12, end = new Date()) {
  const start = new Date(end);
  start.setMonth(start.getMonth() - (months - 1), 1);
  start.setHours(0, 0, 0, 0);
  const rows = await Lead.aggregate<{ _id: string; count: number; won: number }>([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } },
        count: { $sum: 1 },
        won: { $sum: { $cond: [{ $eq: ["$status", "won"] }, 1, 0] } },
      },
    },
  ]);
  const byMonth = new Map(rows.map((r) => [r._id, r]));
  const out: { key: string; label: string; count: number; won: number }[] = [];
  const cursor = new Date(start);
  for (let i = 0; i < months; i++) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    out.push({
      key,
      label: cursor.toLocaleString("en-IN", { month: "short", ...(cursor.getMonth() === 0 || i === 0 ? { year: "2-digit" } : {}) }),
      count: byMonth.get(key)?.count ?? 0,
      won: byMonth.get(key)?.won ?? 0,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return out;
}

export async function leadBreakdowns(range: DateRange = {}) {
  const match = createdIn(range);
  const [bySource, byService, byStatus] = await Promise.all([groupCount("source", match), groupCount("service", match), groupCount("status", match)]);
  return {
    bySource: LEAD_SOURCES.map((s) => ({ key: s, label: SOURCE_LABELS[s], count: bySource.get(s)?.count ?? 0, value: bySource.get(s)?.value ?? 0 })),
    byService: CRM_SERVICES.map((s) => ({ key: s, label: SERVICE_LABELS[s], count: byService.get(s)?.count ?? 0, value: byService.get(s)?.value ?? 0 })),
    byStatus: LEAD_STATUSES.map((s) => ({ key: s, label: LEAD_STATUS_LABELS[s], count: byStatus.get(s)?.count ?? 0, value: byStatus.get(s)?.value ?? 0 })),
  };
}

export async function getDashboard() {
  await connectToDatabase();
  const { end } = istDayRange();
  const monthAgo = new Date(Date.now() - 30 * 864e5);

  const [
    totalContacts,
    contacts30,
    totalLeads,
    leads30,
    newLeads,
    qualifiedLeads,
    followUpsDue,
    overdueTasks,
    customers,
    lostLeads,
    wonLeads,
    breakdowns,
    monthly,
    recentContacts,
    recentLeads,
    upcoming,
    gmailImports,
    whatsapp,
    website,
    reminders,
  ] = await Promise.all([
    Contact.countDocuments(),
    Contact.countDocuments({ createdAt: { $gte: monthAgo } }),
    Lead.countDocuments(),
    Lead.countDocuments({ createdAt: { $gte: monthAgo } }),
    Lead.countDocuments({ status: "new" }),
    Lead.countDocuments({ status: "qualified" }),
    Task.countDocuments({ status: "open", dueAt: { $lte: end } }),
    Task.countDocuments({ status: "open", dueAt: { $lt: istDayRange().start } }),
    Contact.countDocuments({ status: "customer" }),
    Lead.countDocuments({ status: "lost" }),
    Lead.countDocuments({ status: "won" }),
    leadBreakdowns(),
    monthlyLeads(12),
    Contact.find().sort({ createdAt: -1 }).limit(5).select("name company source createdAt").lean(),
    Lead.find().sort({ updatedAt: -1 }).limit(5).select("number title name status updatedAt value").lean(),
    Task.find({ status: "open" }).sort({ dueAt: 1 }).limit(6).populate("contactId", "name").lean(),
    Activity.find({ type: "gmail.imported" }).sort({ createdAt: -1 }).limit(5).lean(),
    Activity.find({ type: "whatsapp.received" }).sort({ createdAt: -1 }).limit(5).populate("contactId", "name").lean(),
    Activity.find({ type: "booking.submitted" }).sort({ createdAt: -1 }).limit(5).populate("contactId", "name company").lean(),
    Task.countDocuments({ status: "open", remindAt: { $lte: new Date() } }),
  ]);

  const openPipeline = breakdowns.byStatus.filter((s) => (OPEN_LEAD_STATUSES as string[]).includes(s.key));
  const closed = wonLeads + lostLeads;

  return {
    kpis: { totalContacts, contacts30, totalLeads, leads30, newLeads, qualifiedLeads, followUpsDue, overdueTasks, customers, lostLeads, wonLeads, reminders },
    conversion: {
      won: wonLeads,
      lost: lostLeads,
      winRate: closed ? wonLeads / closed : null,
      leadToCustomer: totalLeads ? wonLeads / totalLeads : null,
      openValue: openPipeline.reduce((s, x) => s + x.value, 0),
      openCount: openPipeline.reduce((s, x) => s + x.count, 0),
    },
    breakdowns,
    monthly,
    recent: { recentContacts, recentLeads, upcoming, gmailImports, whatsapp, website },
  };
}

/** Reports for a date range (by lead creation date). */
export async function getReports(range: DateRange) {
  await connectToDatabase();
  const match = createdIn(range);
  const months = range.from && range.to ? Math.min(36, Math.max(1, monthsBetween(range.from, range.to))) : 12;

  const [breakdowns, monthly, wonLost, conversionBySource, taskStats] = await Promise.all([
    leadBreakdowns(range),
    monthlyLeads(months, range.to ?? new Date()),
    Lead.aggregate<{ _id: string; count: number; value: number }>([
      { $match: { ...match, status: { $in: ["won", "lost"] } } },
      { $group: { _id: "$status", count: { $sum: 1 }, value: { $sum: "$value" } } },
    ]),
    Lead.aggregate<{ _id: string; total: number; won: number; lost: number }>([
      { $match: match },
      {
        $group: {
          _id: "$source",
          total: { $sum: 1 },
          won: { $sum: { $cond: [{ $eq: ["$status", "won"] }, 1, 0] } },
          lost: { $sum: { $cond: [{ $eq: ["$status", "lost"] }, 1, 0] } },
        },
      },
    ]),
    followUpPerformance(range),
  ]);

  const won = wonLost.find((x) => x._id === "won") ?? { count: 0, value: 0 };
  const lost = wonLost.find((x) => x._id === "lost") ?? { count: 0, value: 0 };
  const totalLeads = breakdowns.byStatus.reduce((s, x) => s + x.count, 0);
  const open = breakdowns.byStatus.filter((s) => (OPEN_LEAD_STATUSES as string[]).includes(s.key));

  return {
    totalLeads,
    breakdowns,
    monthly,
    won: { count: won.count, value: won.value },
    lost: { count: lost.count, value: lost.value },
    winRate: won.count + lost.count ? won.count / (won.count + lost.count) : null,
    conversionRate: totalLeads ? won.count / totalLeads : null,
    conversionBySource: LEAD_SOURCES.map((s) => {
      const r = conversionBySource.find((x) => x._id === s);
      return { key: s, label: SOURCE_LABELS[s], total: r?.total ?? 0, won: r?.won ?? 0, lost: r?.lost ?? 0, rate: r?.total ? r.won / r.total : null };
    }),
    pipeline: { openCount: open.reduce((s, x) => s + x.count, 0), openValue: open.reduce((s, x) => s + x.value, 0), wonValue: won.value },
    followUps: taskStats,
  };
}

function monthsBetween(a: Date, b: Date) {
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
}

/** Follow-ups due in the range: done on time, done late, still open (overdue or not yet due). */
async function followUpPerformance(range: DateRange) {
  const due: Record<string, Date> = {};
  if (range.from) due.$gte = range.from;
  if (range.to) due.$lte = range.to;
  const match = Object.keys(due).length ? { dueAt: due } : {};
  const now = new Date();
  const [row] = await Task.aggregate<{ total: number; onTime: number; late: number; overdue: number; pending: number }>([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        onTime: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "done"] }, { $lte: ["$completedAt", "$dueAt"] }] }, 1, 0] } },
        late: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "done"] }, { $gt: ["$completedAt", "$dueAt"] }] }, 1, 0] } },
        overdue: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "open"] }, { $lt: ["$dueAt", now] }] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "open"] }, { $gte: ["$dueAt", now] }] }, 1, 0] } },
      },
    },
  ]);
  return row ?? { total: 0, onTime: 0, late: 0, overdue: 0, pending: 0 };
}
