import { adminRoute } from "@/lib/crm/auth/guard";
import { ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { taskUpdate } from "@/lib/crm/schemas";
import { deleteTask, updateTask } from "@/services/crm/taskService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = adminRoute(async (req, { params, session }) => {
  const patch = await readJson(req, taskUpdate);
  const task = await updateTask(idParam(params), patch, session.email);
  return ok({ task: JSON.parse(JSON.stringify(task)) });
});

export const DELETE = adminRoute(async (_req, { params }) => {
  await deleteTask(idParam(params));
  return ok();
});
