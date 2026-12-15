import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM encryption for secrets stored in MongoDB (Gmail and WhatsApp tokens).
 * The key is CRM_ENCRYPTION_KEY (32 random bytes, base64). Format: v1.<iv>.<tag>.<ciphertext>.
 */
function key(): Buffer {
  const k = Buffer.from(process.env.CRM_ENCRYPTION_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("CRM_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  return k;
}

export function encryptionReady(): boolean {
  return Buffer.from(process.env.CRM_ENCRYPTION_KEY ?? "", "base64").length === 32;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSecret(stored: string): string {
  const [v, iv, tag, data] = stored.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unrecognised secret format.");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}
