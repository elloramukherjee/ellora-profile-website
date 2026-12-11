"use client";

import { motion } from "framer-motion";
import { SectionHeading } from "@/components/ui/SectionHeading";

const steps = [
  { n: "01", title: "Discovery", body: "Understand the business, challenges and requirements." },
  { n: "02", title: "Strategy", body: "Define the solution, architecture and project scope." },
  { n: "03", title: "Design", body: "Create a premium user experience and application design." },
  { n: "04", title: "Development", body: "Build, test and integrate the solution." },
  { n: "05", title: "Launch & Support", body: "Deploy the application and provide ongoing improvements." },
];

const ease = [0.22, 1, 0.36, 1] as const;

export function ProcessSection() {
  return (
    <section id="process" className="section bg-ivory">
      <div className="container">
        <SectionHeading
          eyebrow="How I work"
          title={
            <>
              From Idea to <em className="font-normal text-accent-dark">Intelligent Solution.</em>
            </>
          }
          description="A clear, collaborative process — so you always know what's happening, what's next, and why."
        />

        <ol className="relative mt-12 grid gap-10 lg:grid-cols-5 lg:gap-8">
          {/* connecting line */}
          <motion.span
            aria-hidden
            className="absolute left-[7px] top-2 h-[calc(100%-1rem)] w-px origin-top bg-accent/50 lg:left-0 lg:top-[7px] lg:h-px lg:w-full lg:origin-left"
            initial={{ scaleX: 0, scaleY: 0 }}
            whileInView={{ scaleX: 1, scaleY: 1 }}
            viewport={{ once: true, margin: "-120px" }}
            transition={{ duration: 1.6, ease }}
          />
          {steps.map((s, i) => (
            <motion.li
              key={s.n}
              className="relative pl-10 lg:pl-0 lg:pt-12"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.8, delay: 0.2 + i * 0.15, ease }}
            >
              <span className="absolute left-0 top-1 h-[15px] w-[15px] rounded-full border border-accent bg-ivory lg:top-0">
                <span className="absolute inset-[4px] rounded-full bg-accent" />
              </span>
              <p className="font-serif text-4xl text-accent/70">{s.n}</p>
              <h3 className="mt-3 text-[1.4rem]">{s.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{s.body}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
