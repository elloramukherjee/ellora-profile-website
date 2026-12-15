import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/crm/auth/session";
import { audit } from "@/lib/crm/audit";
import { ipHash, publicOrigin } from "@/lib/crm/http";
import { rateLimit } from "@/lib/rateLimit";
import { finishGmailConnect } from "@/services/crm/gmailService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Google sends the admin back here after they allow (or refuse) read access to Gmail. */
export async function GET(req: NextRequest) {
  const back = (q: string) => {
    const res = NextResponse.redirect(new URL(`/admin/crm/gmail?${q}`, process.env.NEXT_PUBLIC_SITE_URL || publicOrigin(req)), 303);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  };
  try {
    const session = await getSession();
    if (!session) return back("connect=session");
    if (!rateLimit(`gmail-callback:${session.id}`, 10, 10 * 60_000)) return back("connect=busy");
    const sp = req.nextUrl.searchParams;
    const r = await finishGmailConnect({ code: sp.get("code"), state: sp.get("state"), error: sp.get("error") }, session.id, session.email);
    if (!r.ok) {
      await audit({ action: "gmail.connect_failed", actor: session.email, detail: r.reason, ipHash: ipHash(req) });
      return back(`connect=${r.reason}`);
    }
    await audit({ action: "gmail.connected", actor: session.email, target: r.account, detail: "read-only", ipHash: ipHash(req) });
    return back("connect=ok");
  } catch (err) {
    console.error("[crm] gmail callback:", err instanceof Error ? err.message : err);
    return back("connect=token");
  }
}
