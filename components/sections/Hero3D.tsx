"use client";

import Image from "next/image";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Check, Sparkles } from "lucide-react";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Hero visual: a pre-rendered 3D scene (website + AI orb + automation workflow).
 * Gently floats and tilts toward the pointer on desktop; stays still for reduced-motion visitors.
 */
export function Hero3D() {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-7, 7]), { stiffness: 120, damping: 18 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), { stiffness: 120, damping: 18 });

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }
  function onLeave() {
    mx.set(0);
    my.set(0);
  }

  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[560px] [perspective:1200px]"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {/* warm glow + faint ring behind the scene */}
      <div
        aria-hidden
        className="absolute inset-[4%] rounded-full"
        style={{ background: "radial-gradient(closest-side, rgba(217,201,175,0.55), rgba(237,232,223,0.25) 60%, transparent)" }}
      />
      <motion.div
        aria-hidden
        className="absolute inset-[9%] rounded-full border border-accent/25"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.4, delay: 0.2, ease }}
      />

      <motion.div
        className="relative h-full w-full"
        style={reduce ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.1, delay: 0.15, ease }}
      >
        <motion.div
          className="relative h-full w-full"
          animate={reduce ? undefined : { y: [0, -10, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        >
          <Image
            src="/images/hero-3d.webp"
            alt="3D illustration of a website, an AI assistant and a connected automation workflow"
            fill
            priority
            sizes="(min-width: 1024px) 560px, 90vw"
            className="select-none object-contain drop-shadow-[0_30px_40px_rgba(132,106,67,0.18)]"
            draggable={false}
          />
        </motion.div>
      </motion.div>

      {/* floating labels */}
      <motion.div
        aria-hidden
        className="absolute right-0 top-[14%] hidden items-center sm:flex gap-2.5 border border-line bg-white/85 px-3.5 py-2.5 shadow-soft backdrop-blur-sm sm:right-[-2%]"
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.9, delay: 0.7, ease }}
      >
        <span className="flex h-7 w-7 items-center justify-center bg-ink text-accent-light">
          <Sparkles size={14} strokeWidth={1.5} />
        </span>
        <span className="text-[12px] leading-tight">
          <span className="block font-medium text-ink">AI Assistant</span>
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Online 24/7
          </span>
        </span>
      </motion.div>

      <motion.div
        aria-hidden
        className="absolute bottom-[10%] left-0 hidden items-center sm:flex gap-2.5 border border-line bg-white/85 px-3.5 py-2.5 shadow-soft backdrop-blur-sm sm:left-[-3%]"
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.9, delay: 0.9, ease }}
      >
        <span className="flex h-7 w-7 items-center justify-center bg-accent text-white">
          <Check size={14} strokeWidth={2} />
        </span>
        <span className="text-[12px] leading-tight">
          <span className="block font-medium text-ink">Workflow automated</span>
          <span className="text-muted">Enquiry → CRM → Follow-up</span>
        </span>
      </motion.div>
    </div>
  );
}
