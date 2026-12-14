import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok, readJson } from "@/lib/crm/http";
import { settingsUpdate } from "@/lib/crm/schemas";
import { connectToDatabase } from "@/lib/mongodb";
import { CrmSetting } from "@/models/crm/CrmSetting";
import { getCrmSettings } from "@/services/crm/contactService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute(async () => ok({ settings: await getCrmSettings() }));

export const PATCH = adminRoute(async (req, { session }) => {
  const patch = await readJson(req, settingsUpdate);
  await connectToDatabase();
  await CrmSetting.updateOne({ _id: "crm" }, { $set: patch }, { upsert: true });
  await audit({ action: "settings.updated", actor: session.email, detail: Object.keys(patch).join(", "), ipHash: ipHash(req) });
  return ok({ settings: await getCrmSettings() });
});
