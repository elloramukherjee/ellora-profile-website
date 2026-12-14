import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "crypto";
import { ZodError, type ZodType } from "zod";

/** An error whose message is safe to show to the admin. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const ok = (data: Record<string, unknown> = {}, status = 200) => NextResponse.json({ ok: true, ...data }, { status });

export const fail = (status: number, error: string, extra?: Record<string, unknown>) =>
  NextResponse.json({ ok: false, error, ...extra }, { status });

/** Hashed client IP, so logs and rate limits never hold raw addresses. */
export function ipHash(req: NextRequest | Request): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || (req as NextRequest).ip || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

/** The public origin of this request, as the browser sees it (Railway sits behind a proxy). */
export function publicOrigin(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0] || req.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Rejects requests whose Origin header names another site (CSRF defence). */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const allowed = new Set([req.nextUrl.origin, publicOrigin(req)]);
  if (process.env.NEXT_PUBLIC_SITE_URL) allowed.add(process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, ""));
  return allowed.has(origin);
}

/** Reads and validates a JSON body with a size limit. */
export async function readJson<T>(req: NextRequest, schema: ZodType<T>, maxBytes = 100_000): Promise<T> {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError(415, "Unsupported content type.");
  }
  const raw = await req.text();
  if (raw.length > maxBytes) throw new HttpError(413, "Request too large.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
  return schema.parse(body);
}

/** Turns thrown errors into safe JSON responses (no stack traces or internals). */
export function errorResponse(err: unknown, context: string) {
  if (err instanceof HttpError) return fail(err.status, err.message, err.extra);
  if (err instanceof ZodError) {
    return fail(422, "Please check the highlighted fields.", { fieldErrors: err.flatten().fieldErrors });
  }
  if (typeof err === "object" && err !== null && (err as { code?: number }).code === 11000) {
    return fail(409, "A record with these details already exists.");
  }
  console.error(`[crm] ${context}:`, err instanceof Error ? err.message : err);
  return fail(500, "Something went wrong. Please try again.");
}
