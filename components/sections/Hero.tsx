"use client";

import { motion } from "framer-motion";
import { ArrowRight, MapPin } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { BookCallButton } from "@/components/ui/BookCallButton";
import { Hero3D } from "./Hero3D";
import { siteConfig } from "@/data/site";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-ivory">
      {/* soft background: warm glow on the right and a fading grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 h-[720px] w-[720px] rounded-full"
        style={{ background: "radial-gradient(closest-side, rgba(217,201,175,0.45), transparent)" }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(#e6dfd2 1px, transparent 1px), linear-gradient(90deg, #e6dfd2 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 70% 60% at 70% 40%, black, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 70% 40%, black, transparent 75%)",
        }}
      />
      <div className="container relative grid items-center gap-10 pb-14 pt-10 md:pb-16 md:pt-12 lg:grid-cols-12 lg:gap-10 lg:pb-16 lg:pt-12">
        <div className="lg:col-span-7">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease }}
            className="eyebrow"
          >
            Web Development · AI Solutions · Automation
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.1, ease }}
            className="mt-6 text-[2.5rem] leading-[1.04] sm:text-5xl lg:text-[3.7rem] xl:text-[4.2rem]"
          >
            Building Digital Experiences That <em className="font-normal text-accent-dark">Move Businesses</em> Forward.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.25, ease }}
            className="mt-6 max-w-xl text-base leading-relaxed text-muted"
          >
            I help businesses build beautiful websites, intelligent AI solutions and automated workflows that simplify
            operations and accelerate growth.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.4, ease }}
            className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
          >
            <LinkButton href="/#services" variant="outline">
              Explore My Services
              <ArrowRight size={16} strokeWidth={1.5} className="transition-transform group-hover:translate-x-1" aria-hidden />
            </LinkButton>
            <BookCallButton />
          </motion.div>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.9, delay: 0.6, ease }}
            className="mt-8 flex items-center gap-2 text-[13px] text-muted"
          >
            <MapPin size={14} strokeWidth={1.5} className="text-accent-dark" aria-hidden />
            {siteConfig.contact.locationNote}
          </motion.p>
        </div>
        <div className="lg:col-span-5">
          <Hero3D />
        </div>
      </div>
    </section>
  );
}
