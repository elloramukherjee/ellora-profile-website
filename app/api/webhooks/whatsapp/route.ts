import { NextResponse, type NextRequest } from "next/server";
import { validSignature, verifyToken, parseWebhook, whatsappConfig } from "@/lib/crm/whatsapp";
import { ipHash } from "@/lib/crm/http";
import { rateLimit } from "@/lib/rateLimit";
import { applyStatuses, storeInbound } from "@/services/crm/whatsappService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 1_000_000;
const text = (body: string, status: number) => new NextResponse(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Meta's one-time webhook check when you save the callback URL in the Meta app. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const challenge = sp.get("hub.challenge") ?? "";
  if (sp.get("hub.mode") === "subscribe" && verifyToken(sp.get("hub.verify_token")) && /^[\w-]{1,200}$/.test(challenge)) {
    return text(challenge, 200);
  }
  return text("Forbidden", 403);
}

/** Incoming WhatsApp messages and delivery reports. Only requests signed by Meta are accepted. */
export async function POST(req: NextRequest) {
  if (!whatsappConfig().receive) return text("Not configured", 503);
  if (!rateLimit(`wa-webhook:${ipHash(req)}`, 600, 60_000)) return text("Too many requests", 429);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return text("Too large", 413);
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > MAX_BODY) return text("Too large", 413);
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"))) return text("Invalid signature", 401);

  let body: unknown;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return text("Invalid JSON", 400);
  }
  if ((body as { object?: string })?.object !== "whatsapp_business_account") return text("OK", 200);
  try {
    const { messages, statuses } = parseWebhook(body);
    await storeInbound(messages);
    await applyStatuses(statuses);
    return text("OK", 200);
  } catch (err) {
    // A 500 makes Meta retry later; storing is idempotent, so nothing is saved twice.
    console.error("[crm] whatsapp webhook:", err instanceof Error ? err.message : err);
    return text("Error", 500);
  }
}
