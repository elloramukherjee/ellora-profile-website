import { adminRoute } from "@/lib/crm/auth/guard";
import { HttpError, ok, readJson } from "@/lib/crm/http";
import { idParam } from "@/lib/crm/params";
import { noteInput } from "@/lib/crm/schemas";
import { connectToDatabase } from "@/lib/mongodb";
import { Contact } from "@/models/crm/Contact";
import { logActivity } from "@/services/crm/activityService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = adminRoute(async (req, { params, session }) => {
  const id = idParam(params);
  const { text } = await readJson(req, noteInput);
  await connectToDatabase();
  if (!(await Contact.exists({ _id: id }))) throw new HttpError(404, "Contact not found.");
  const a = await logActivity({ type: "note.added", contactId: id, description: text, actor: session.email });
  return ok({ id: a._id.toString() }, 201);
});
