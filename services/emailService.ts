import "server-only";
import { sendMail, isGmailConfigured } from "@/lib/gmail";
import { serviceLabel } from "@/data/services";
import { siteConfig } from "@/data/site";
import type { BookingFormValues } from "@/lib/validation";

type BookingEmailData = Omit<BookingFormValues, "budget"> & { budget?: string; timezone?: string; id: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function layout(title: string, inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#F8F7F4;font-family:Helvetica,Arial,sans-serif;color:#222222;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F4;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #EAE7E1;">
<tr><td style="padding:28px 36px;border-bottom:1px solid #EAE7E1;font-family:Georgia,serif;font-size:20px;letter-spacing:6px;">ELLORA</td></tr>
<tr><td style="padding:36px;">
<h1 style="margin:0 0 20px;font-family:Georgia,serif;font-weight:normal;font-size:26px;line-height:1.3;">${title}</h1>
${inner}
</td></tr>
<tr><td style="padding:20px 36px;border-top:1px solid #EAE7E1;font-size:12px;color:#6E6E6E;">${esc(siteConfig.tagline)}</td></tr>
</table></td></tr></table></body></html>`;
}

function row(label: string, value?: string) {
  return `<tr><td style="padding:10px 0;border-bottom:1px solid #EAE7E1;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#846A43;width:38%;vertical-align:top;">${esc(label)}</td>
<td style="padding:10px 0;border-bottom:1px solid #EAE7E1;font-size:14px;vertical-align:top;">${value ? esc(value) : '<span style="color:#9a9a9a">—</span>'}</td></tr>`;
}

export function buildAdminEmail(b: BookingEmailData) {
  const service = serviceLabel(b.service);
  const date = formatDate(b.preferredDate);
  const tz = b.timezone ? ` (${b.timezone})` : "";
  const fields: [string, string | undefined][] = [
    ["Name", b.name],
    ["Email", b.email],
    ["Company", b.company],
    ["Phone / WhatsApp", b.phone],
    ["Service", service],
    ["Preferred date", date],
    ["Preferred time", `${b.preferredTime}${tz}`],
    ["Budget", b.budget],
    ["Booking ID", b.id],
  ];

  const html = layout(
    `New discovery call request from ${esc(b.name)}`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${fields.map(([l, v]) => row(l, v)).join("")}</table>
<p style="margin:28px 0 8px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#846A43;">Project description</p>
<p style="margin:0;font-size:14px;line-height:1.7;white-space:pre-wrap;">${esc(b.projectDescription)}</p>
<p style="margin:28px 0 0;font-size:13px;color:#6E6E6E;">Reply to this email to respond directly to ${esc(b.name)}.</p>`,
  );

  const text = [
    "New Discovery Call Booking",
    "",
    ...fields.map(([l, v]) => `${l}: ${v || "—"}`),
    "",
    "Project description:",
    b.projectDescription,
  ].join("\n");

  return { subject: `New Discovery Call Booking – ${b.name}`, html, text };
}

export function buildVisitorEmail(b: BookingEmailData) {
  const service = serviceLabel(b.service);
  const date = formatDate(b.preferredDate);
  const tz = b.timezone ? ` (${b.timezone})` : "";
  const firstName = b.name.split(" ")[0];

  const html = layout(
    `Thank you, ${esc(firstName)}.`,
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;">I've received your discovery call request and I'm looking forward to learning about your project.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
${row("Service", service)}${row("Requested date", date)}${row("Requested time", `${b.preferredTime}${tz}`)}
</table>
<p style="margin:0 0 16px;font-size:15px;line-height:1.7;"><strong>Please note:</strong> this is a booking <em>request</em>, not a confirmed appointment yet. I'll review your details and reply within 1–2 business days to confirm a time that works for both of us, or suggest an alternative.</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.7;">If you'd like to add anything in the meantime, simply reply to this email.</p>
<p style="margin:28px 0 0;font-size:15px;line-height:1.7;">Warm regards,<br/><span style="font-family:Georgia,serif;font-size:18px;">Ellora</span></p>`,
  );

  const text = [
    `Thank you, ${firstName}.`,
    "",
    "I've received your discovery call request.",
    "",
    `Service: ${service}`,
    `Requested date: ${date}`,
    `Requested time: ${b.preferredTime}${tz}`,
    "",
    "Please note: this is a booking request, not a confirmed appointment yet. I'll reply within 1–2 business days to confirm a time or suggest an alternative.",
    "",
    "Warm regards,",
    "Ellora",
  ].join("\n");

  return { subject: "Thank You for Your Discovery Call Request", html, text };
}

export type EmailResult = "sent" | "failed" | "skipped";

async function attempt(fn: () => Promise<unknown>, label: string): Promise<EmailResult> {
  try {
    await fn();
    return "sent";
  } catch (err) {
    // Log server-side only — never returned to the browser.
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[email] ${label} failed:`, message);
    if (/invalid_grant/i.test(message)) {
      console.error(
        "[email] The Gmail refresh token is invalid or expired. Generate a new one with `npm run gmail:token` (see README).",
      );
    }
    return "failed";
  }
}

export async function sendBookingEmails(b: BookingEmailData): Promise<{ admin: EmailResult; visitor: EmailResult }> {
  if (!isGmailConfigured()) {
    console.warn("[email] Gmail API not configured — skipping booking emails.");
    return { admin: "skipped", visitor: "skipped" };
  }
  const adminTo = process.env.ADMIN_EMAIL || (process.env.GMAIL_USER_EMAIL as string);
  const adminMail = buildAdminEmail(b);
  const visitorMail = buildVisitorEmail(b);

  const [admin, visitor] = await Promise.all([
    attempt(
      () => sendMail({ to: adminTo, ...adminMail, replyTo: b.email, fromName: "Ellora Website" }),
      "admin notification",
    ),
    attempt(() => sendMail({ to: b.email, toName: b.name, ...visitorMail }), "visitor acknowledgement"),
  ]);
  return { admin, visitor };
}
