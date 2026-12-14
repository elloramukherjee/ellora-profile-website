import type { NextRequest } from "next/server";
import { timingSafeEqual } from "crypto";
import { z } from "zod";
import { isLimited, recordHit } from "@/lib/rateLimit";
import { audit } from "@/lib/crm/audit";
import { verifyPassword } from "@/lib/crm/auth/password";
import { adminEmail, createSession, isAdminConfigured } from "@/lib/crm/auth/session";
import { errorResponse, fail, ipHash, isSameOrigin, ok, readJson } from "@/lib/crm/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_IP = 10;
const MAX_FAILS_PER_EMAIL = 5;

function sameText(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return fail(403, "Invalid origin.");
    if (!isAdminConfigured()) return fail(503, "Admin login has not been set up yet.");

    const { email, password } = await readJson(req, schema, 2_000);
    const ip = ipHash(req);
    const ipKey = `login-fail:ip:${ip}`;
    const emailKey = `login-fail:email:${email}`;

    if (isLimited(ipKey, MAX_FAILS_PER_IP, WINDOW_MS) || isLimited(emailKey, MAX_FAILS_PER_EMAIL, WINDOW_MS)) {
      await audit({ action: "login.blocked", actor: email, outcome: "failure", detail: "rate limited", ipHash: ip });
      return fail(429, "Too many failed attempts. Please wait 15 minutes and try again.");
    }

    // Always run the password check, so a wrong email takes as long as a wrong password.
    const passwordOk = await verifyPassword(password, process.env.CRM_ADMIN_PASSWORD_HASH as string);
    const emailOk = sameText(email, adminEmail());

    if (!(emailOk && passwordOk)) {
      recordHit(ipKey);
      recordHit(emailKey);
      await audit({ action: "login.failed", actor: email, outcome: "failure", ipHash: ip });
      return fail(401, "Incorrect email or password.");
    }

    await createSession(email, { ipHash: ip, userAgent: req.headers.get("user-agent") ?? "" });
    await audit({ action: "login.success", actor: email, ipHash: ip });
    return ok();
  } catch (err) {
    return errorResponse(err, "login");
  }
}
