import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "crypto";

/**
 * Password hashing with scrypt (memory-hard, built into Node).
 * Stored format: scrypt:N:r:p:<salt base64url>:<hash base64url>
 * The ":" separator keeps the value safe in .env files, where "$" would be expanded.
 * scripts/crm-setup.mjs produces the same format.
 */
const KEYLEN = 64;

function scrypt(password: string, salt: Buffer, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, KEYLEN, { ...opts, maxmem: 128 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const N = 32768, r = 8, p = 1;
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { N, r, p });
  return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join(":");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const N = Number(n), R = Number(r), P = Number(p);
  if (![N, R, P].every(Number.isInteger) || N < 16384 || N > 1048576) return false;
  try {
    const expected = Buffer.from(hashB64, "base64url");
    const key = await scrypt(password, Buffer.from(saltB64, "base64url"), { N, r: R, p: P });
    return expected.length === key.length && timingSafeEqual(expected, key);
  } catch {
    return false;
  }
}
