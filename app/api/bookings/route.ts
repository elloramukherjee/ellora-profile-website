import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "crypto";
import { bookingRequestSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/rateLimit";
import { createBooking } from "@/services/bookingService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIN_FILL_MS = 3000; // humans take longer than 3s to fill the form
const GENERIC_ERROR = "Something went wrong while sending your request. Please try again, or email me directly.";

function clientKey(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.ip || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export async function POST(req: NextRequest) {
  // Same-origin check (blocks cross-site form posts).
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin && origin !== process.env.NEXT_PUBLIC_SITE_URL) {
    return NextResponse.json({ ok: false, error: "Invalid origin." }, { status: 403 });
  }

  if (!req.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ ok: false, error: "Unsupported content type." }, { status: 415 });
  }

  let body: unknown;
  try {
    const raw = await req.text();
    if (raw.length > 20_000) {
      return NextResponse.json({ ok: false, error: "Request too large." }, { status: 413 });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  const parsed = bookingRequestSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    // A filled honeypot means a bot: pretend success, store nothing.
    if (fieldErrors.website) return NextResponse.json({ ok: true, id: null });
    return NextResponse.json(
      { ok: false, error: "Please check the highlighted fields.", fieldErrors },
      { status: 422 },
    );
  }

  const data = parsed.data;
  const elapsed = Date.now() - data.startedAt;
  if (elapsed < MIN_FILL_MS) {
    return NextResponse.json({ ok: true, id: null }); // silently drop bot-speed submissions
  }

  if (!rateLimit(clientKey(req), 5, 60 * 60 * 1000)) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please try again later or email me directly." },
      { status: 429 },
    );
  }

  if (!process.env.MONGODB_URI) {
    console.error("[booking] MONGODB_URI is not set — cannot save bookings.");
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 503 });
  }

  const result = await createBooking(data);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id: result.id, emailSent: result.emailSent }, { status: result.duplicate ? 200 : 201 });
}

export function GET() {
  return NextResponse.json({ ok: false, error: "Method not allowed." }, { status: 405 });
}
