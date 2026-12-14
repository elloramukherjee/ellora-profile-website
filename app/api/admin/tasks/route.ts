import { adminRoute } from "@/lib/crm/auth/guard";
import { HttpError, ok, readJson } from "@/lib/crm/http";
import { taskInput } from "@/lib/crm/schemas";
import { createTask, listTasks, type TaskView } from "@/services/crm/taskService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIEWS: TaskView[] = ["overdue", "today", "upcoming", "completed"];

export const GET = adminRoute(async (req) => {
  const view = (req.nextUrl.searchParams.get("view") ?? "today") as TaskView;
  if (!VIEWS.includes(view)) throw new HttpError(400, "Unknown view.");
  const tasks = await listTasks(view);
  return ok({ tasks: JSON.parse(JSON.stringify(tasks)) });
});

export const POST = adminRoute(async (req, { session }) => {
  const input = await readJson(req, taskInput);
  const task = await createTask(input, session.email);
  return ok({ id: task._id.toString() }, 201);
});
