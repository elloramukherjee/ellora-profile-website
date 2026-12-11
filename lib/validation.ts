import { z } from "zod";
import { SERVICE_SLUGS } from "@/types";

/** Time slots offered in the booking form (visitor's local time). */
export const TIME_SLOTS = [
  "09:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "02:00 PM",
  "03:00 PM",
  "04:00 PM",
  "05:00 PM",
  "06:00 PM",
] as const;

export const BUDGET_OPTIONS = [
  "Not sure yet",
  "Under ₹25,000",
  "₹25,000 – ₹75,000",
  "₹75,000 – ₹2,00,000",
  "Above ₹2,00,000",
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isoDay(offsetDays: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Please keep this under ${max} characters`)
    .optional()
    .or(z.literal(""));

/** Fields the visitor fills in — shared by the client form and the API. */
export const bookingFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your full name")
    .max(100, "Name is too long"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Please enter your email")
    .max(254)
    .email("Please enter a valid email address"),
  company: optionalText(120),
  phone: z
    .string()
    .trim()
    .max(25)
    .regex(/^[+\d\s()-]*$/, "Use digits, spaces, +, - or brackets only")
    .optional()
    .or(z.literal("")),
  service: z.enum(SERVICE_SLUGS, {
    errorMap: () => ({ message: "Please choose a service" }),
  }),
  preferredDate: z
    .string()
    .regex(DATE_RE, "Please choose a date")
    // Allow "yesterday" in UTC so visitors ahead of UTC are not rejected.
    .refine((v) => v >= isoDay(-1), "Please choose a future date")
    .refine((v) => v <= isoDay(366), "Please choose a date within the next year"),
  preferredTime: z.enum(TIME_SLOTS, {
    errorMap: () => ({ message: "Please choose a time" }),
  }),
  budget: z.enum(BUDGET_OPTIONS).optional().or(z.literal("")),
  projectDescription: z
    .string()
    .trim()
    .min(20, "Please share a little more detail (at least 20 characters)")
    .max(3000, "Please keep this under 3000 characters"),
});

/** Extra metadata sent with the form for spam protection and de-duplication. */
export const bookingRequestSchema = bookingFormSchema.extend({
  timezone: z.string().max(64).optional().or(z.literal("")),
  submissionId: z.string().uuid(),
  // Honeypot: real users never see or fill this field.
  website: z.string().max(0).optional().or(z.literal("")),
  // Timestamp (ms) of when the form was rendered.
  startedAt: z.number().int().positive(),
});

export type BookingFormValues = z.infer<typeof bookingFormSchema>;
export type BookingRequest = z.infer<typeof bookingRequestSchema>;
