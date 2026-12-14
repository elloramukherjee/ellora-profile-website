import type { Metadata } from "next";
import { Bell, CalendarCheck2 } from "lucide-react";
import { TaskFormButton, TaskItem, type TaskRow } from "@/components/crm/Tasks";
import { EmptyState, PageHeader, Panel } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { plain } from "@/lib/crm/plain";
import { getCrmSettings } from "@/services/crm/contactService";
import { dueReminders, listTasks } from "@/services/crm/taskService";

export const metadata: Metadata = { title: "Follow-ups" };
export const dynamic = "force-dynamic";

function Section({ title, tasks, overdue = false, empty }: { title: string; tasks: TaskRow[]; overdue?: boolean; empty: string }) {
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          {title}
          <span className={`rounded-full px-2 text-[12px] font-normal ${overdue && tasks.length ? "bg-red-50 text-red-800" : "bg-ivory text-muted"}`}>{tasks.length}</span>
        </span>
      }
      bodyClassName=""
    >
      {tasks.length === 0 ? (
        <p className="px-5 py-5 text-[14px] text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {tasks.map((t) => (
            <TaskItem key={t._id} task={t} overdue={overdue} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default async function TasksPage() {
  await requireAdminPage();
  const [overdue, today, upcoming, completed, reminders, settings] = await Promise.all([
    listTasks("overdue"),
    listTasks("today"),
    listTasks("upcoming"),
    listTasks("completed", { limit: 30 }),
    dueReminders(),
    getCrmSettings(),
  ]);
  const nothing = !overdue.length && !today.length && !upcoming.length && !completed.length;

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Follow-ups"
        description="Your to-do list for every contact and lead. Reminders appear here and on the dashboard. Nothing is ever sent automatically."
        actions={<TaskFormButton defaultReminder={settings.defaultReminderMinutes} />}
      />
      {reminders.length > 0 && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-accent-light bg-[#F8F4EE] px-5 py-4 text-[14px] text-ink" role="status">
          <Bell size={18} className="mt-0.5 shrink-0 text-accent-dark" aria-hidden="true" />
          <p>
            <span className="font-medium">
              {reminders.length} reminder{reminders.length === 1 ? "" : "s"} due:
            </span>{" "}
            {reminders.slice(0, 4).map((r) => r.title).join(" · ")}
            {reminders.length > 4 ? " …" : ""}
          </p>
        </div>
      )}
      {nothing ? (
        <Panel>
          <EmptyState icon={<CalendarCheck2 size={22} aria-hidden="true" />} title="No follow-ups yet">
            Add one here, or from a contact or lead. Website enquiries create a &ldquo;reply&rdquo; follow-up automatically.
          </EmptyState>
        </Panel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Section title="Overdue" tasks={plain(overdue)} overdue empty="Nothing overdue. Nice." />
            <Section title="Today" tasks={plain(today)} empty="Nothing due today." />
          </div>
          <div className="flex flex-col gap-6">
            <Section title="Upcoming" tasks={plain(upcoming)} empty="Nothing scheduled yet." />
            <Section title="Completed" tasks={plain(completed)} empty="Completed follow-ups appear here." />
          </div>
        </div>
      )}
    </>
  );
}
