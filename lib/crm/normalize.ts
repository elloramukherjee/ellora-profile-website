/**
 * Normalisation used for duplicate detection.
 * Emails: trimmed and lower-cased.
 * Phones: "+<country code><number>", digits only. Numbers without a country code are
 * assumed to be in CRM_DEFAULT_COUNTRY_CODE (default 91, India).
 */
export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function normalizePhone(phone: string | null | undefined, defaultCountry = process.env.CRM_DEFAULT_COUNTRY_CODE || "91"): string {
  const raw = (phone ?? "").trim();
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (raw.startsWith("+")) return digits.length >= 7 ? `+${digits}` : "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = defaultCountry + digits.slice(1);
  else if (digits.length <= 10) digits = defaultCountry + digits;
  return digits.length >= 7 && digits.length <= 15 ? `+${digits}` : "";
}

/** Escape user text for use inside a MongoDB $regex. */
export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
