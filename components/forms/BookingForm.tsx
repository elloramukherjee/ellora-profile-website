"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CalendarCheck, Loader2, AlertCircle } from "lucide-react";
import { BUDGET_OPTIONS, TIME_SLOTS, bookingFormSchema, type BookingFormValues } from "@/lib/validation";
import { serviceOptions, serviceLabel } from "@/data/services";
import { siteConfig } from "@/data/site";
import type { ServiceSlug } from "@/types";

interface Props {
  defaultService?: ServiceSlug;
  defaultDescription?: string;
  idPrefix?: string;
}

function localISODate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const tz = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
        (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16),
      );
}

type FieldErrors = Partial<Record<keyof BookingFormValues, string[]>>;

export function BookingForm({ defaultService, defaultDescription, idPrefix = "bk" }: Props) {
  const submissionId = useRef<string>("");
  const startedAt = useRef<number>(0);
  const honeypot = useRef<HTMLInputElement>(null);
  const [minDate, setMinDate] = useState<string>();
  const [maxDate, setMaxDate] = useState<string>();
  const [timezone, setTimezone] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<BookingFormValues | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  useEffect(() => {
    submissionId.current = newId();
    startedAt.current = Date.now();
    setMinDate(localISODate(1));
    setMaxDate(localISODate(365));
    try {
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    } catch {
      /* ignore */
    }
  }, []);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      email: "",
      company: "",
      phone: "",
      service: defaultService ?? ("" as ServiceSlug),
      preferredDate: "",
      preferredTime: "" as BookingFormValues["preferredTime"],
      budget: "",
      projectDescription: defaultDescription ?? "",
    },
  });

  const onSubmit = async (values: BookingFormValues) => {
    setServerError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          timezone,
          submissionId: submissionId.current,
          startedAt: startedAt.current,
          website: honeypot.current?.value ?? "",
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | { ok: boolean; error?: string; emailSent?: boolean; fieldErrors?: FieldErrors }
        | null;

      if (!res.ok || !json?.ok) {
        if (json?.fieldErrors) {
          for (const [field, msgs] of Object.entries(json.fieldErrors)) {
            if (msgs?.[0] && field in values) {
              setError(field as keyof BookingFormValues, { message: msgs[0] });
            }
          }
        }
        setServerError(json?.error ?? "Something went wrong. Please try again.");
        return;
      }
      setEmailSent(Boolean(json.emailSent));
      setSubmitted(values);
    } catch {
      setServerError("Network error — please check your connection and try again.");
    }
  };

  const id = (name: string) => `${idPrefix}-${name}`;
  const err = (name: keyof BookingFormValues) =>
    errors[name]?.message ? (
      <p id={id(`${name}-error`)} role="alert" className="field-error">
        {errors[name]?.message}
      </p>
    ) : null;
  const a11y = (name: keyof BookingFormValues) => ({
    id: id(name),
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? id(`${name}-error`) : undefined,
  });

  return (
    <AnimatePresence mode="wait" initial={false}>
      {submitted ? (
        <motion.div
          key="success"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="py-6 text-center"
          role="status"
          aria-live="polite"
        >
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-accent/50 bg-ivory text-accent-dark">
            <CalendarCheck size={26} strokeWidth={1.3} />
          </span>
          <h3 className="mt-8 text-4xl">Thank you, {submitted.name.split(" ")[0]}.</h3>
          <p className="mx-auto mt-4 max-w-md leading-relaxed text-muted">
            Your discovery call request has been received.{" "}
            {emailSent ? (
              <>
                A confirmation email is on its way to <span className="text-ink">{submitted.email}</span>.
              </>
            ) : (
              <>
                I&rsquo;ll be in touch at <span className="text-ink">{submitted.email}</span>.
              </>
            )}
          </p>
          <dl className="mx-auto mt-8 max-w-sm divide-y divide-line border-y border-line text-left text-sm">
            {[
              ["Service", serviceLabel(submitted.service)],
              [
                "Requested",
                `${new Date(submitted.preferredDate + "T00:00:00").toLocaleDateString(undefined, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })} · ${submitted.preferredTime}`,
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mx-auto mt-6 max-w-md text-[13px] leading-relaxed text-muted">
            Please note: this is a <strong className="font-medium text-ink">booking request</strong>, not a
            confirmed appointment. I&rsquo;ll reply within 1–2 business days to confirm the time or suggest an
            alternative.
          </p>
        </motion.div>
      ) : (
        <motion.form
          key="form"
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          aria-busy={isSubmitting}
          className="grid gap-x-8 gap-y-6 sm:grid-cols-2"
        >
          {/* Honeypot (hidden from humans and assistive tech) */}
          <div aria-hidden="true" className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden">
            <label htmlFor={id("website")}>Website</label>
            <input ref={honeypot} id={id("website")} name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>

          <div>
            <label htmlFor={id("name")} className="field-label">
              Full name <span className="text-accent-dark">*</span>
            </label>
            <input {...register("name")} {...a11y("name")} autoComplete="name" className="field" placeholder="Your name" />
            {err("name")}
          </div>
          <div>
            <label htmlFor={id("email")} className="field-label">
              Business email <span className="text-accent-dark">*</span>
            </label>
            <input
              {...register("email")}
              {...a11y("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              className="field"
              placeholder="you@company.com"
            />
            {err("email")}
          </div>
          <div>
            <label htmlFor={id("company")} className="field-label">
              Company <span className="normal-case tracking-normal text-muted">(optional)</span>
            </label>
            <input {...register("company")} {...a11y("company")} autoComplete="organization" className="field" placeholder="Company name" />
            {err("company")}
          </div>
          <div>
            <label htmlFor={id("phone")} className="field-label">
              Phone / WhatsApp <span className="normal-case tracking-normal text-muted">(optional)</span>
            </label>
            <input {...register("phone")} {...a11y("phone")} type="tel" inputMode="tel" autoComplete="tel" className="field" placeholder="+91 …" />
            {err("phone")}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={id("service")} className="field-label">
              Service interested in <span className="text-accent-dark">*</span>
            </label>
            <select {...register("service")} {...a11y("service")} className="field">
              <option value="" disabled>
                Select a service
              </option>
              {serviceOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {err("service")}
          </div>
          <div>
            <label htmlFor={id("preferredDate")} className="field-label">
              Preferred date <span className="text-accent-dark">*</span>
            </label>
            <input {...register("preferredDate")} {...a11y("preferredDate")} type="date" min={minDate} max={maxDate} className="field" />
            {err("preferredDate")}
          </div>
          <div>
            <label htmlFor={id("preferredTime")} className="field-label">
              Preferred time <span className="text-accent-dark">*</span>
            </label>
            <select {...register("preferredTime")} {...a11y("preferredTime")} className="field">
              <option value="" disabled>
                Select a time
              </option>
              {TIME_SLOTS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {timezone && !errors.preferredTime && (
              <p className="mt-2 text-[12px] text-muted">Your local time · {timezone}</p>
            )}
            {err("preferredTime")}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={id("budget")} className="field-label">
              Project budget <span className="normal-case tracking-normal text-muted">(optional)</span>
            </label>
            <select {...register("budget")} {...a11y("budget")} className="field">
              <option value="">Prefer not to say</option>
              {BUDGET_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={id("projectDescription")} className="field-label">
              Project description <span className="text-accent-dark">*</span>
            </label>
            <textarea
              {...register("projectDescription")}
              {...a11y("projectDescription")}
              rows={4}
              className="field resize-y"
              placeholder="Tell me about your business, the challenge you're facing, and what you'd like to build."
            />
            {err("projectDescription")}
          </div>

          <div className="sm:col-span-2">
            {serverError && (
              <div role="alert" className="mb-6 flex items-start gap-3 border border-red-800/20 bg-red-50 px-4 py-3 text-sm text-red-900">
                <AlertCircle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" />
                <span>
                  {serverError}{" "}
                  <a href={`mailto:${siteConfig.contact.email}`} className="underline underline-offset-4">
                    {siteConfig.contact.email}
                  </a>
                </span>
              </div>
            )}
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-sm text-[13px] leading-relaxed text-muted">
                Your selected time is a <span className="text-ink">request</span>, not a confirmed appointment. I&rsquo;ll
                confirm by email within 1–2 business days.
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="group inline-flex h-14 shrink-0 items-center justify-center gap-3 bg-ink px-8 text-[13px] font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-accent-dark disabled:cursor-wait disabled:opacity-70"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden /> Sending…
                  </>
                ) : (
                  <>
                    Book My Free Discovery Call
                    <ArrowUpRight size={16} strokeWidth={1.5} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
