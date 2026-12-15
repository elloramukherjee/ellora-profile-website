import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * WhatsApp Business Cloud API (Meta's official API). Messages arrive through a webhook that
 * Meta signs with the app secret; replies are sent with the Graph API. Nothing is ever sent
 * automatically: every reply is approved by the admin.
 */

function testBase(): string | undefined {
  const raw = process.env.CRM_TEST_API_BASE;
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return ["localhost", "127.0.0.1"].includes(u.hostname) ? `${raw.replace(/\/$/, "")}/graph` : undefined;
  } catch {
    return undefined;
  }
}

export const WEBHOOK_PATH = "/api/webhooks/whatsapp";
const env = (k: string) => process.env[k]?.trim() ?? "";
export const apiVersion = () => env("WHATSAPP_API_VERSION") || "v23.0";

export function whatsappConfig() {
  const phoneNumberId = env("WHATSAPP_PHONE_NUMBER_ID");
  return {
    receive: Boolean(env("WHATSAPP_APP_SECRET") && env("WHATSAPP_VERIFY_TOKEN")),
    send: Boolean(env("WHATSAPP_ACCESS_TOKEN") && phoneNumberId),
    phoneNumberId,
  };
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Meta's webhook check: the verify token you typed in the Meta app must match ours. */
export function verifyToken(token: string | null): boolean {
  const expected = env("WHATSAPP_VERIFY_TOKEN");
  return Boolean(expected && token && safeEqual(token, expected));
}

/** X-Hub-Signature-256: "sha256=" + HMAC-SHA256 of the exact request body with the app secret. */
export function validSignature(raw: Buffer, header: string | null): boolean {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  return safeEqual(header, expected);
}

/* ─── Webhook payload ─── */

export interface WaInbound {
  id: string;
  from: string; // digits, with country code
  name: string;
  at: Date;
  kind: string;
  text: string;
}
export interface WaStatus {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  at: Date;
  error: string;
}

type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");

const MEDIA_LABEL: Record<string, string> = { image: "Photo", video: "Video", audio: "Voice message", document: "Document", sticker: "Sticker" };

/** Turns one WhatsApp message into readable text. Media is described, never downloaded. */
export function messageText(m: Obj): string {
  const type = str(m.type);
  if (type === "text") return str(o(m.text).body);
  if (MEDIA_LABEL[type]) {
    const media = o(m[type]);
    const extra = str(media.caption) || str(media.filename);
    return `[${MEDIA_LABEL[type]}]${extra ? ` ${extra}` : ""}`;
  }
  if (type === "location") {
    const l = o(m.location);
    return `[Location] ${[str(l.name), str(l.address)].filter(Boolean).join(", ") || `${l.latitude}, ${l.longitude}`}`;
  }
  if (type === "button") return str(o(m.button).text) || "[Button]";
  if (type === "interactive") {
    const i = o(m.interactive);
    return str(o(i.button_reply).title) || str(o(i.list_reply).title) || "[Reply]";
  }
  if (type === "contacts") return "[Shared a contact]";
  if (type === "order") return "[Order]";
  return `[${type || "Unsupported"} message]`;
}

/** Reads a webhook body. Changes for a different phone number than ours are skipped. */
export function parseWebhook(body: unknown): { messages: WaInbound[]; statuses: WaStatus[] } {
  const ours = whatsappConfig().phoneNumberId;
  const messages: WaInbound[] = [];
  const statuses: WaStatus[] = [];
  const entries = Array.isArray(o(body).entry) ? (o(body).entry as unknown[]) : [];
  for (const entry of entries) {
    const changes = Array.isArray(o(entry).changes) ? (o(entry).changes as unknown[]) : [];
    for (const ch of changes) {
      if (str(o(ch).field) !== "messages") continue;
      const value = o(o(ch).value);
      if (ours && str(o(value.metadata).phone_number_id) !== ours) continue;
      const names = new Map(
        (Array.isArray(value.contacts) ? (value.contacts as unknown[]) : []).map((c) => [str(o(c).wa_id), str(o(o(c).profile).name)]),
      );
      for (const raw of Array.isArray(value.messages) ? (value.messages as unknown[]) : []) {
        const m = o(raw);
        const type = str(m.type);
        if (!str(m.id) || !/^\d{6,15}$/.test(str(m.from)) || type === "reaction" || type === "system" || type === "ephemeral") continue;
        const ts = Number(m.timestamp);
        messages.push({
          id: str(m.id).slice(0, 200),
          from: str(m.from),
          name: (names.get(str(m.from)) ?? "").slice(0, 120),
          at: new Date(Number.isFinite(ts) && ts > 0 ? ts * 1000 : Date.now()),
          kind: type.slice(0, 30) || "unknown",
          text: messageText(m).slice(0, 4096),
        });
      }
      for (const raw of Array.isArray(value.statuses) ? (value.statuses as unknown[]) : []) {
        const s = o(raw);
        const status = str(s.status);
        if (!["sent", "delivered", "read", "failed"].includes(status) || !str(s.id)) continue;
        const err = o(Array.isArray(s.errors) ? s.errors[0] : undefined);
        const ts = Number(s.timestamp);
        statuses.push({
          id: str(s.id),
          status: status as WaStatus["status"],
          at: new Date(Number.isFinite(ts) && ts > 0 ? ts * 1000 : Date.now()),
          error: (str(o(err.error_data).details) || str(err.message) || str(err.title)).slice(0, 300),
        });
      }
    }
  }
  return { messages, statuses };
}

/* ─── Sending ─── */

export class WhatsAppSendError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const SEND_ERRORS: Record<number, string> = {
  131047: "More than 24 hours have passed since their last message, so WhatsApp only allows an approved template now.",
  131026: "WhatsApp could not deliver to this number (it may not be on WhatsApp).",
  131051: "WhatsApp does not support this message type.",
  130429: "WhatsApp's sending limit was reached. Please try again shortly.",
  131056: "Too many messages to this number in a short time. Please wait a little.",
  190: "WhatsApp rejected the access token. Update WHATSAPP_ACCESS_TOKEN on the server.",
  100: "WhatsApp rejected the request. Check WHATSAPP_PHONE_NUMBER_ID.",
};

/** Sends a plain-text WhatsApp message. Returns Meta's message id. */
export async function sendText(toDigits: string, body: string): Promise<string> {
  const cfg = whatsappConfig();
  if (!cfg.send) throw new WhatsAppSendError("Sending is not set up (WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID).", 409);
  const base = testBase() ?? "https://graph.facebook.com";
  let res: Response;
  try {
    res = await fetch(`${base}/${apiVersion()}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${env("WHATSAPP_ACCESS_TOKEN")}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: toDigits, type: "text", text: { preview_url: false, body } }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new WhatsAppSendError("Could not reach WhatsApp. Please try again.", 502);
  }
  const data = (await res.json().catch(() => null)) as { messages?: { id: string }[]; error?: { code?: number; message?: string } } | null;
  if (!res.ok || !data?.messages?.[0]?.id) {
    const code = data?.error?.code ?? 0;
    console.error("[crm] whatsapp send failed:", res.status, code, data?.error?.message);
    throw new WhatsAppSendError(SEND_ERRORS[code] ?? "WhatsApp did not accept the message. Please try again.", code === 131047 ? 422 : 502);
  }
  return data.messages[0].id;
}
