"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, MessageCircle } from "lucide-react";
import { whatsappLink } from "@/data/site";
import { useEnquiry } from "./EnquiryContext";

/** Floating WhatsApp button, scroll-to-top button and sticky mobile "Book a Call" bar. */
export function FloatingActions() {
  const [visible, setVisible] = useState(false);
  const { openEnquiry, open } = useEnquiry();
  const wa = whatsappLink();

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        <AnimatePresence>
          {visible && (
            <motion.button
              key="top"
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="flex h-11 w-11 items-center justify-center border border-line bg-white text-ink shadow-soft transition-colors hover:border-accent"
              aria-label="Scroll to top"
            >
              <ArrowUp size={17} strokeWidth={1.4} />
            </motion.button>
          )}
        </AnimatePresence>
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat on WhatsApp"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lift transition-transform hover:scale-105"
          >
            <MessageCircle size={24} strokeWidth={1.6} aria-hidden />
          </a>
        )}
      </div>

      {/* Sticky mobile CTA */}
      <AnimatePresence>
        {visible && !open && (
          <motion.div
            initial={{ y: 80 }}
            animate={{ y: 0 }}
            exit={{ y: 80 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 p-3 backdrop-blur sm:hidden"
          >
            <button
              type="button"
              onClick={() => openEnquiry()}
              className="h-12 w-full bg-ink text-[13px] font-medium uppercase tracking-[0.14em] text-white"
            >
              Book a Free Discovery Call
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
