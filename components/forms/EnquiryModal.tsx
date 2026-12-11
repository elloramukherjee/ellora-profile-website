"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEnquiry } from "@/components/layout/EnquiryContext";
import { BookingForm } from "./BookingForm";

export function EnquiryModal() {
  const { open, prefill, closeEnquiry } = useEnquiry();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocused.current = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLElement>("input:not([tabindex='-1']),select,textarea")?.focus(), 80);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeEnquiry();
      if (e.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]),[href],input:not([tabindex="-1"]),select,textarea,[tabindex]:not([tabindex="-1"])',
          ),
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      lastFocused.current?.focus?.();
    };
  }, [open, closeEnquiry]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={closeEnquiry} aria-hidden />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="enquiry-title"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto bg-white shadow-lift"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-6 border-b border-line bg-white/95 px-6 py-6 backdrop-blur sm:px-10">
              <div>
                <p className="eyebrow">Discovery call</p>
                <h2 id="enquiry-title" className="mt-3 text-3xl sm:text-4xl">
                  Let&rsquo;s talk about your next project.
                </h2>
              </div>
              <button
                type="button"
                onClick={closeEnquiry}
                className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-ink transition-colors hover:text-accent-dark"
                aria-label="Close"
              >
                <X size={22} strokeWidth={1.25} />
              </button>
            </div>
            <div className="px-6 py-8 sm:px-10 sm:py-10">
              <BookingForm
                key={`${prefill.service ?? ""}|${prefill.projectDescription ?? ""}`}
                idPrefix="modal"
                defaultService={prefill.service}
                defaultDescription={prefill.projectDescription}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
