import "server-only";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { timingSafeEqual } from "crypto";
import { rateLimit } from "@/lib/rateLimit";
import { errorResponse, fail, isSameOrigin } from "@/lib/crm/http";
import { getSession, type AdminSession } from "./session";
import { CSRF_HEADER } from "./sign";

/** For admin pages (Server Components): the session, or a redirect to the login page. */
export async function requireAdminPage(): Promise<AdminSession> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return session;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function tokensMatch(a: string | null, b: string) {
  if (!a) return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

type RouteContext = { params: Record<string, string> };
export type AdminContext = RouteContext & { session: AdminSession };

/**
 * Wraps an admin API route handler:
 *  - requires a valid session (401 otherwise)
 *  - for state-changing methods, requires a same-site Origin and the session's CSRF token (403)
 *  - applies a per-session rate limit
 *  - converts thrown errors into safe JSON responses
 */
export function adminRoute(handler: (req: NextRequest, ctx: AdminContext) => Promise<Response>) {
  return async (req: NextRequest, ctx: RouteContext = { params: {} }) => {
    try {
      const session = await getSession();
      if (!session) return fail(401, "Not signed in.");

      if (!SAFE_METHODS.has(req.method)) {
        if (!isSameOrigin(req)) return fail(403, "Invalid origin.");
        if (!tokensMatch(req.headers.get(CSRF_HEADER), session.csrfToken)) {
          return fail(403, "Your session token is missing or out of date. Please reload the page.");
        }
      }

      if (!rateLimit(`admin-api:${session.id}`, 600, 60_000)) {
        return fail(429, "Too many requests. Please slow down.");
      }

      return await handler(req, { ...ctx, session });
    } catch (err) {
      return errorResponse(err, `${req.method} ${req.nextUrl.pathname}`);
    }
  };
}
