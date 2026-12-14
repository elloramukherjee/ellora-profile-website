import { adminRoute } from "@/lib/crm/auth/guard";
import { audit } from "@/lib/crm/audit";
import { ipHash, ok } from "@/lib/crm/http";
import { backfillBookings } from "@/services/crm/websiteIntake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Adds website bookings that are not in the CRM yet (for example, ones made before the CRM existed). */
export const POST = adminRoute(async (req, { session }) => {
  const result = await backfillBookings();
  await audit({ action: "bookings.backfilled", actor: session.email, detail: `${result.done} added, ${result.failed} failed`, ipHash: ipHash(req) });
  return ok(result);
});
