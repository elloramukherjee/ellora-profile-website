import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, getSessionSecret, verifySigned } from "@/lib/crm/auth/sign";

/**
 * First line of defence for the private CRM: every /admin page and /api/admin
 * endpoint needs a correctly signed session cookie. Route handlers and pages then
 * check the session against the database (logout, expiry), so this is not the only check.
 */
const PUBLIC_PATHS = new Set(["/admin/login", "/api/admin/auth/login"]);

function publicOrigin(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0] || req.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}

async function gate(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  const secret = getSessionSecret();
  const token = secret ? await verifySigned(req.cookies.get(SESSION_COOKIE)?.value, secret) : null;
  if (token) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  }
  const url = new URL("/admin/login", publicOrigin(req));
  if (pathname !== "/admin" && pathname !== "/admin/crm") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export async function middleware(req: NextRequest) {
  const res = await gate(req);
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*"],
};
