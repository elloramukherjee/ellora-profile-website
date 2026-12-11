"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { BookCallButton } from "@/components/ui/BookCallButton";
import { HeroVisual } from "./HeroVisual";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-ivory">
      <div className="container grid items-center gap-10 pb-14 pt-10 md:pb-16 md:pt-12 lg:grid-cols-12 lg:gap-10 lg:pb-16 lg:pt-12">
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
        </div>
        <div className="lg:col-span-5">
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}
