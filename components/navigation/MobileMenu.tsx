"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { siteConfig } from "@/data/site";
import { BookCallButton } from "@/components/ui/BookCallButton";

export function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="mobile-menu"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-x-0 bottom-0 top-[68px] z-[45] flex flex-col bg-ivory lg:hidden"
        >
          <nav aria-label="Mobile" className="container flex flex-1 flex-col pt-10">
            <ul className="space-y-1">
              {siteConfig.nav.map((item, i) => (
                <motion.li
                  key={item.href}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 * i + 0.1, duration: 0.4 }}
                >
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className="flex items-baseline gap-4 border-b border-line py-4 font-serif text-4xl text-ink"
                  >
                    <span className="font-sans text-[11px] tracking-[0.2em] text-accent-dark">0{i + 1}</span>
                    {item.label}
                  </Link>
                </motion.li>
              ))}
            </ul>
            <div className="mt-auto pb-10 pt-8" onClick={onClose}>
              <BookCallButton label="Book a Discovery Call" className="w-full" size="lg" />
            </div>
          </nav>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
