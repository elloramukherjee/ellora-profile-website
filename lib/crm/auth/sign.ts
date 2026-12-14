/**
 * HMAC-SHA256 signing with the Web Crypto API, so the same code runs in
 * middleware (Edge runtime) and in Node route handlers.
 */
const encoder = new TextEncoder();
const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string) {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
    ]);
    keyCache.set(secret, key);
  }
  return key;
}

function toBase64Url(buf: ArrayBuffer) {
  let bin = "";
  for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Constant-time string comparison. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function mac(value: string, secret: string) {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(value));
  return toBase64Url(sig);
}

export async function signValue(value: string, secret: string) {
  return `${value}.${await mac(value, secret)}`;
}

/** Returns the original value when the signature is valid, otherwise null. */
export async function verifySigned(signed: string | undefined | null, secret: string): Promise<string | null> {
  if (!signed || !secret) return null;
  const dot = signed.lastIndexOf(".");
  if (dot <= 0) return null;
  const value = signed.slice(0, dot);
  const expected = await mac(value, secret);
  return safeEqual(signed.slice(dot + 1), expected) ? value : null;
}

export const SESSION_COOKIE = "crm_session";
export const CSRF_COOKIE = "crm_csrf";
export const CSRF_HEADER = "x-csrf-token";

/** The session secret must be long enough to resist guessing. */
export function getSessionSecret(): string | null {
  const s = process.env.CRM_SESSION_SECRET ?? "";
  return s.length >= 32 ? s : null;
}
