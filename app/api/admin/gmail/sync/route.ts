import { adminRoute } from "@/lib/crm/auth/guard";
import { HttpError, ok } from "@/lib/crm/http";
import { rateLimit } from "@/lib/rateLimit";
import { syncGmailStep } from "@/services/crm/gmailService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** One step of the Gmail sync. The browser repeats it while `more` is true. */
export const POST = adminRoute(async (_req, { session }) => {
  if (!rateLimit(`gmail-sync:${session.id}`, 120, 10 * 60_000)) throw new HttpError(429, "Too many syncs. Please wait a few minutes.");
  return ok({ progress: await syncGmailStep() });
});
