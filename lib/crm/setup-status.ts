import "server-only";
import { isAdminConfigured } from "@/lib/crm/auth/session";

/** What is configured on the server. Values are never returned, only whether they are set. */
export function setupStatus() {
  const encKey = process.env.CRM_ENCRYPTION_KEY ?? "";
  return {
    admin: isAdminConfigured(),
    encryptionKey: Buffer.from(encKey, "base64").length === 32,
    gemini: Boolean(process.env.GEMINI_API_KEY),
    gmailSend: Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN),
    whatsappEnv: Boolean(process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN),
    whatsappSend: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
  };
}
