"use client";

import Image from "next/image";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";

const ease = [0.22, 1, 0.36, 1] as const;
const FADE =
  "linear-gradient(to right, transparent, #000 7%, #000 93%, transparent), linear-gradient(to bottom, transparent, #000 8%, #000 92%, transparent)";

/**
 * Hero visual: a 3D scene of a workflow automation linking Gmail, WhatsApp, AI agents and more around a website.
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
      className="relative mx-auto aspect-[16/9] w-full max-w-[720px] [perspective:1400px]"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {/* warm glow behind the scene */}
      <div
        aria-hidden
        className="absolute -inset-[6%] rounded-full"
        style={{ background: "radial-gradient(closest-side, rgba(217,201,175,0.5), rgba(237,232,223,0.2) 65%, transparent)" }}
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
          animate={reduce ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          // Soft-fade the picture's edges into the page background
          style={{ maskImage: FADE, WebkitMaskImage: FADE, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}
        >
          <Image
            src="/images/workflow-automation-hero2.webp"
            alt="Workflow automation connecting Gmail, WhatsApp, a database, AI agents, documents and APIs around a laptop and phone showing a responsive website"
            fill
            priority
            sizes="(min-width: 1024px) 720px, 94vw"
            className="select-none object-cover"
            draggable={false}
          />
        </motion.div>
      </motion.div>
    </div>
  );
}
