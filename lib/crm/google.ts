import "server-only";

/**
 * Google endpoints used by the CRM. CRM_TEST_API_BASE points them at a local fake during
 * the automated tests; it is only honoured for a localhost address, so it can never send
 * tokens anywhere else.
 */
function testBase(): string | undefined {
  const raw = process.env.CRM_TEST_API_BASE;
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return ["localhost", "127.0.0.1"].includes(u.hostname) ? raw.replace(/\/$/, "") : undefined;
  } catch {
    return undefined;
  }
}
const T = testBase();
export const GOOGLE = {
  authorize: T ? `${T}/o/oauth2/v2/auth` : "https://accounts.google.com/o/oauth2/v2/auth",
  token: T ? `${T}/token` : "https://oauth2.googleapis.com/token",
  revoke: T ? `${T}/revoke` : "https://oauth2.googleapis.com/revoke",
  gmail: T ? `${T}/gmail/v1/users/me` : "https://gmail.googleapis.com/gmail/v1/users/me",
  gemini: T ? `${T}/gemini/v1beta` : "https://generativelanguage.googleapis.com/v1beta",
};

/** Read-only access to Gmail: the CRM can never send, delete or change email. */
export const GMAIL_READ_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

/** The same Google OAuth client the site uses for booking emails (GOOGLE_* names also accepted). */
export function googleClient() {
  const id = process.env.GOOGLE_CLIENT_ID || process.env.GMAIL_CLIENT_ID || "";
  const secret = process.env.GOOGLE_CLIENT_SECRET || process.env.GMAIL_CLIENT_SECRET || "";
  return { id, secret, configured: Boolean(id && secret) };
}

/** Where Google sends the admin back after they approve access. Must be listed in Google Cloud. */
export function gmailRedirectUri(origin: string) {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/$/, "");
  return `${base}/api/admin/integrations/gmail/callback`;
}

export class GoogleApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export async function googleFetch<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(init.timeoutMs ?? 20_000), cache: "no-store" });
  } catch {
    throw new GoogleApiError("Could not reach Google. Please try again.", 0);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const d = data as { error?: string | { message?: string; status?: string }; error_description?: string } | null;
    const code = typeof d?.error === "string" ? d.error : d?.error?.status;
    const msg = typeof d?.error === "string" ? d.error_description || d.error : d?.error?.message;
    throw new GoogleApiError(msg || `Google returned ${res.status}.`, res.status, code);
  }
  return data as T;
}
