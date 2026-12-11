import "server-only";
import { auth, gmail as gmailApi, type gmail_v1 } from "@googleapis/gmail";

/**
 * Server-side Gmail API client using OAuth 2.0 with a long-lived refresh token.
 * The OAuth2 client refreshes access tokens automatically when they expire.
 */
let client: gmail_v1.Gmail | null = null;

export function isGmailConfigured(): boolean {
  return Boolean(
    process.env.GMAIL_CLIENT_ID &&
      process.env.GMAIL_CLIENT_SECRET &&
      process.env.GMAIL_REFRESH_TOKEN &&
      process.env.GMAIL_USER_EMAIL,
  );
}

function getClient(): gmail_v1.Gmail {
  if (client) return client;
  if (!isGmailConfigured()) throw new Error("Gmail API credentials are not configured");

  const oauth2 = new auth.OAuth2(process.env.GMAIL_CLIENT_ID, process.env.GMAIL_CLIENT_SECRET);
  oauth2.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  client = gmailApi({ version: "v1", auth: oauth2 });
  return client;
}

/** Remove CR/LF so user input can never inject extra MIME headers. */
function headerSafe(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** RFC 2047 encoding for non-ASCII header values (e.g. names, en-dashes). */
function encodeHeader(value: string) {
  const safe = headerSafe(value);
  return /^[\x20-\x7E]*$/.test(safe)
    ? safe
    : `=?UTF-8?B?${Buffer.from(safe, "utf8").toString("base64")}?=`;
}

function formatAddress(email: string, name?: string) {
  const addr = headerSafe(email);
  return name ? `${encodeHeader(name.replace(/["<>]/g, ""))} <${addr}>` : addr;
}

function base64Lines(text: string) {
  return Buffer.from(text, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
}

export interface SendMailOptions {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  fromName?: string;
}

export async function sendMail(opts: SendMailOptions): Promise<string | null | undefined> {
  const gmail = getClient();
  const from = process.env.GMAIL_USER_EMAIL as string;
  const boundary = `ellora_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;

  const headers = [
    `From: ${formatAddress(from, opts.fromName ?? "Ellora")}`,
    `To: ${formatAddress(opts.to, opts.toName)}`,
    opts.replyTo ? `Reply-To: ${headerSafe(opts.replyTo)}` : null,
    `Subject: ${encodeHeader(opts.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].filter(Boolean);

  const message = [
    ...headers,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(opts.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(opts.html),
    `--${boundary}--`,
  ].join("\r\n");

  const raw = Buffer.from(message, "utf8").toString("base64url");
  const res = await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
  return res.data.id;
}
