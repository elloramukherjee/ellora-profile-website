import { adminRoute } from "@/lib/crm/auth/guard";
import { ok } from "@/lib/crm/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Who is signed in, and until when. */
export const GET = adminRoute(async (_req, { session }) =>
  ok({ email: session.email, expiresAt: session.expiresAt.toISOString() }),
);
