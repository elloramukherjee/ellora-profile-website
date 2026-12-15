import "server-only";

/** The parts of a Gmail API message (format=full) that the CRM reads. */
export interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: GmailPart[];
}
export interface GmailMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}

export interface ParsedEmail {
  externalId: string;
  threadId: string;
  labels: string[];
  fromName: string;
  fromAddress: string;
  to: string[];
  subject: string;
  snippet: string;
  body: string;
  receivedAt: Date;
  automated: boolean;
}

const MAX_BODY = 20_000;

function header(part: GmailPart | undefined, name: string): string {
  const h = part?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value ?? "";
}

/** Decodes RFC 2047 "encoded words" (Gmail usually decodes these already). */
export function decodeWords(value: string): string {
  return value.replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (_, charset: string, enc: string, text: string) => {
    try {
      const bytes =
        enc.toUpperCase() === "B"
          ? Buffer.from(text, "base64")
          : Buffer.from(
              text.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16))),
              "latin1",
            );
      return decodeBytes(bytes, charset);
    } catch {
      return text;
    }
  });
}

function decodeBytes(bytes: Buffer, charset = "utf-8"): string {
  try {
    return new TextDecoder(charset.trim().toLowerCase() || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

const EMAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** "Priya Sharma" <priya@x.com>  →  { name: "Priya Sharma", address: "priya@x.com" } */
export function parseAddress(value: string): { name: string; address: string } {
  const v = decodeWords(value).trim();
  const angle = v.match(/^(.*)<([^>]+)>\s*$/);
  if (angle) {
    return { name: angle[1].trim().replace(/^"|"$/g, "").replace(/\\"/g, '"').trim(), address: angle[2].trim().toLowerCase() };
  }
  const m = v.match(EMAIL_RE);
  return { name: "", address: (m?.[0] ?? "").toLowerCase() };
}

export function addressList(value: string): string[] {
  return [...new Set((decodeWords(value).match(EMAIL_RE) ?? []).map((a) => a.toLowerCase()))];
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", rupee: "₹" };

/** Turns an HTML email into readable plain text. The result is only ever shown as text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head|title)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|table)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9#]+);/gi, (m, e: string) => {
      const k = e.toLowerCase();
      if (k.startsWith("#x")) return String.fromCodePoint(parseInt(k.slice(2), 16) || 32);
      if (k.startsWith("#") && k !== "#39") return String.fromCodePoint(parseInt(k.slice(1), 10) || 32);
      return ENTITIES[k] ?? m;
    })
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function charsetOf(part: GmailPart): string {
  return header(part, "Content-Type").match(/charset="?([^";\s]+)/i)?.[1] ?? "utf-8";
}

function partText(part: GmailPart): string {
  if (!part.body?.data) return "";
  return decodeBytes(Buffer.from(part.body.data, "base64url"), charsetOf(part));
}

/** Finds the first plain-text body (or the HTML one, converted), skipping attachments. */
function extractBody(root: GmailPart | undefined): string {
  if (!root) return "";
  let plain = "";
  let html = "";
  const walk = (p: GmailPart) => {
    if (plain) return;
    const isAttachment = Boolean(p.filename) || /attachment/i.test(header(p, "Content-Disposition"));
    if (!isAttachment) {
      if (p.mimeType === "text/plain" && p.body?.data) plain = partText(p);
      else if (p.mimeType === "text/html" && p.body?.data && !html) html = partText(p);
    }
    for (const c of p.parts ?? []) walk(c);
  };
  walk(root);
  const text = plain ? plain.replace(/\r\n/g, "\n").trim() : htmlToText(html);
  return text.slice(0, MAX_BODY);
}

const AUTOMATED_SENDER = /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon|postmaster|bounce[s]?|alerts?|news(letter)?|updates?|info|marketing|support-noreply)[@+._-]/i;
const AUTOMATED_LABELS = ["CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_UPDATES", "CATEGORY_FORUMS"];

export function parseGmailMessage(m: GmailMessage): ParsedEmail {
  const p = m.payload;
  const from = parseAddress(header(p, "From"));
  const labels = m.labelIds ?? [];
  const autoSubmitted = header(p, "Auto-Submitted");
  const precedence = header(p, "Precedence");
  const automated =
    Boolean(header(p, "List-Unsubscribe") || header(p, "List-Id")) ||
    (autoSubmitted !== "" && autoSubmitted.toLowerCase() !== "no") ||
    /bulk|list|junk/i.test(precedence) ||
    AUTOMATED_SENDER.test(from.address) ||
    labels.some((l) => AUTOMATED_LABELS.includes(l));
  const internal = Number(m.internalDate);
  const dateHeader = Date.parse(header(p, "Date"));
  const receivedAt = new Date(Number.isFinite(internal) && internal > 0 ? internal : Number.isFinite(dateHeader) ? dateHeader : Date.now());
  return {
    externalId: m.id,
    threadId: m.threadId ?? "",
    labels,
    fromName: from.name.slice(0, 200),
    fromAddress: from.address.slice(0, 254),
    to: [...addressList(header(p, "To")), ...addressList(header(p, "Cc"))].slice(0, 50),
    subject: decodeWords(header(p, "Subject")).trim().slice(0, 500) || "(no subject)",
    snippet: htmlToText(m.snippet ?? "").slice(0, 500),
    body: extractBody(p),
    receivedAt,
    automated,
  };
}

/** The part of a reply worth reading: drops quoted earlier messages and long signatures. */
export function latestPart(body: string): string {
  const lines = body.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .{6,200}wrote:\s*$/.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line.trim()) || /^From: .+/.test(line.trim()) && out.length > 3) break;
    if (line.trim().startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").trim();
}
