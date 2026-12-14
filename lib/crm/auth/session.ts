import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { connectToDatabase } from "@/lib/mongodb";
import { Session } from "@/models/crm/Session";
import { CSRF_COOKIE, SESSION_COOKIE, getSessionSecret, signValue, verifySigned } from "./sign";

export interface AdminSession {
  id: string;
  email: string;
  csrfToken: string;
  expiresAt: Date;
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** True when the admin account and session secret have been configured. */
export function isAdminConfigured(): boolean {
  return Boolean(process.env.CRM_ADMIN_EMAIL && process.env.CRM_ADMIN_PASSWORD_HASH && getSessionSecret());
}

export function adminEmail(): string {
  return (process.env.CRM_ADMIN_EMAIL ?? "").trim().toLowerCase();
}

/** Absolute session lifetime, from CRM_SESSION_HOURS (1–168, default 12). */
function sessionTtlMs() {
  const hours = Number(process.env.CRM_SESSION_HOURS);
  return (Number.isFinite(hours) && hours >= 1 && hours <= 168 ? hours : 12) * 3600_000;
}

function cookieBase(expires: Date) {
  return {
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  };
}

export async function createSession(email: string, meta: { ipHash: string; userAgent: string }) {
  const secret = getSessionSecret();
  if (!secret) throw new Error("CRM_SESSION_SECRET is not configured");

  const token = randomBytes(32).toString("base64url");
  const csrfToken = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionTtlMs());

  await connectToDatabase();
  await Session.create({
    tokenHash: sha256(token),
    csrfToken,
    email,
    expiresAt,
    ipHash: meta.ipHash,
    userAgent: meta.userAgent.slice(0, 300),
  });

  const jar = cookies();
  jar.set(SESSION_COOKIE, await signValue(token, secret), { ...cookieBase(expiresAt), httpOnly: true, sameSite: "lax" });
  // Readable by the admin pages' own scripts, which echo it in the x-csrf-token header.
  jar.set(CSRF_COOKIE, csrfToken, { ...cookieBase(expiresAt), httpOnly: false, sameSite: "strict" });
}

/** The current admin session, validated against the database. Cached per request. */
export const getSession = cache(async (): Promise<AdminSession | null> => {
  const secret = getSessionSecret();
  if (!secret) return null;
  const token = await verifySigned(cookies().get(SESSION_COOKIE)?.value, secret);
  if (!token) return null;

  await connectToDatabase();
  const doc = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } }).lean();
  if (!doc) return null;
  // A changed admin email invalidates older sessions.
  if (doc.email !== adminEmail()) return null;
  return { id: doc._id.toString(), email: doc.email, csrfToken: doc.csrfToken, expiresAt: doc.expiresAt };
});

export async function destroySession() {
  const secret = getSessionSecret();
  const jar = cookies();
  const token = secret ? await verifySigned(jar.get(SESSION_COOKIE)?.value, secret) : null;
  if (token) {
    await connectToDatabase();
    await Session.deleteOne({ tokenHash: sha256(token) });
  }
  jar.set(SESSION_COOKIE, "", { ...cookieBase(new Date(0)), httpOnly: true, sameSite: "lax" });
  jar.set(CSRF_COOKIE, "", { ...cookieBase(new Date(0)), httpOnly: false, sameSite: "strict" });
}
