"use client";

import { motion } from "framer-motion";
import { Bot, Check, FileText, Mail, Users } from "lucide-react";

const float = (delay: number, distance = 8) => ({
  animate: { y: [0, -distance, 0] },
  transition: { duration: 7, repeat: Infinity, ease: "easeInOut" as const, delay },
});

/** Decorative composition: website + AI agent + automation workflow. */
export function HeroVisual() {
  return (
    <div className="relative mx-auto aspect-[1/1] w-full max-w-[460px]" aria-hidden="true">
      {/* backdrop */}
      <div className="absolute inset-[6%] bg-beige" />
      <div
        className="absolute inset-[6%] opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(#e2dbcf 1px, transparent 1px), linear-gradient(90deg, #e2dbcf 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div className="absolute right-[2%] top-[2%] h-[22%] w-[22%] border border-accent/50" />

      {/* Website window */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="absolute left-[12%] top-[14%] w-[72%]"
      >
        <motion.div {...float(0, 6)} className="border border-line bg-white shadow-lift">
          <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
            <span className="h-2 w-2 rounded-full bg-[#E5DFD5]" />
            <span className="h-2 w-2 rounded-full bg-[#E5DFD5]" />
            <span className="h-2 w-2 rounded-full bg-[#E5DFD5]" />
            <span className="ml-3 h-5 flex-1 rounded-sm bg-ivory px-2 text-[9px] leading-5 text-muted">yourbusiness.com</span>
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="font-serif text-[11px] tracking-[0.3em]">STUDIO</span>
              <div className="flex gap-2">
                <span className="h-1 w-6 bg-line" />
                <span className="h-1 w-6 bg-line" />
                <span className="h-1 w-6 bg-line" />
              </div>
            </div>
            <div className="mt-6 grid grid-cols-5 gap-4">
              <div className="col-span-3">
                <p className="font-serif text-[clamp(1rem,2.4vw,1.55rem)] leading-tight">
                  Crafted for <em className="text-accent-dark">growth.</em>
                </p>
                <span className="mt-3 block h-1.5 w-11/12 bg-ivory" />
                <span className="mt-1.5 block h-1.5 w-8/12 bg-ivory" />
                <span className="mt-4 inline-block bg-ink px-3 py-1.5 text-[8px] uppercase tracking-[0.18em] text-white">
                  Get started
                </span>
              </div>
              <div className="col-span-2 bg-gradient-to-br from-[#E9E1D3] to-[#D9C9AF]" />
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="border border-line p-2">
                  <span className="block h-1.5 w-1/2 bg-accent/40" />
                  <span className="mt-2 block h-1 w-full bg-ivory" />
                  <span className="mt-1 block h-1 w-3/4 bg-ivory" />
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* AI agent chat */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 1, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="absolute bottom-[4%] left-0 w-[62%] sm:w-[52%]"
      >
        <motion.div {...float(1.2, 10)} className="border border-line bg-white p-4 shadow-lift">
          <div className="flex items-center gap-2.5 border-b border-line pb-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-white">
              <Bot size={14} strokeWidth={1.5} />
            </span>
            <div>
              <p className="text-[11px] font-medium leading-none">AI Assistant</p>
              <p className="mt-1 flex items-center gap-1 text-[9px] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online 24/7
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-2 text-[10px] leading-snug sm:text-[11px]">
            <p className="ml-auto w-fit max-w-[85%] bg-ivory px-3 py-2">Can I book a consultation this Friday?</p>
            <p className="w-fit max-w-[90%] bg-ink px-3 py-2 text-white">
              Of course — I have 11:00 and 3:00 available. Which suits you?
            </p>
            <p className="flex w-fit gap-1 bg-ivory px-3 py-2.5">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-1 w-1 rounded-full bg-muted"
                  animate={{ opacity: [0.25, 1, 0.25] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </p>
          </div>
        </motion.div>
      </motion.div>

      {/* Automation workflow */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 1, delay: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="absolute bottom-[18%] right-0 hidden w-[42%] sm:block"
      >
        <motion.div {...float(2.4, 7)} className="border border-line bg-white p-4 shadow-lift">
          <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-accent-dark">Workflow</p>
          <ul className="mt-3 space-y-2.5">
            {[
              { icon: FileText, label: "New enquiry" },
              { icon: Users, label: "Added to CRM" },
              { icon: Mail, label: "Follow-up sent" },
            ].map(({ icon: Icon, label }, i) => (
              <li key={label} className="relative flex items-center gap-2.5 text-[10px] sm:text-[11px]">
                {i < 2 && <span className="absolute left-[11px] top-6 h-3 w-px bg-line" />}
                <span className="flex h-6 w-6 items-center justify-center border border-line bg-ivory">
                  <Icon size={11} strokeWidth={1.5} />
                </span>
                <span className="flex-1">{label}</span>
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 1.6 + i * 0.4, type: "spring", stiffness: 300 }}
                  className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-white"
                >
                  <Check size={9} strokeWidth={2.5} />
                </motion.span>
              </li>
            ))}
          </ul>
        </motion.div>
      </motion.div>
    </div>
  );
}
