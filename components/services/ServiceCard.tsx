"use client";

import { ArrowUpRight } from "lucide-react";
import type { Service } from "@/types";
import { services } from "@/data/services";
import { useEnquiry } from "@/components/layout/EnquiryContext";

/** Takes a slug (not the object) because the service's icon component can't be passed from a server component. */
export function ServiceCard({ slug }: { slug: Service["slug"] }) {
  const { openEnquiry } = useEnquiry();
  const service = services.find((s) => s.slug === slug);
  if (!service) return null;
  const Icon = service.icon;

  return (
    <article
      id={service.slug}
      className="card group relative flex h-full flex-col p-7 hover:-translate-y-1 hover:border-accent/50 hover:shadow-lift md:p-8"
    >
      <div className="flex items-start justify-between">
        <span className="flex h-12 w-12 items-center justify-center border border-line bg-ivory text-ink transition-colors duration-500 group-hover:border-accent group-hover:bg-white group-hover:text-accent-dark">
          <Icon size={22} strokeWidth={1.2} aria-hidden />
        </span>
        <span className="font-serif text-3xl text-line transition-colors duration-500 group-hover:text-accent-light">
          {service.number}
        </span>
      </div>
      <h3 className="mt-6 text-[1.6rem] leading-tight">{service.title}</h3>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">{service.description}</p>
      <ul className="mt-5 space-y-2 border-t border-line pt-5 text-[14px] text-ink/85">
        {service.deliverables.map((d) => (
          <li key={d} className="flex items-baseline gap-3">
            <span className="h-px w-3 shrink-0 translate-y-[-3px] bg-accent" aria-hidden />
            {d}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => openEnquiry({ service: service.slug })}
        aria-haspopup="dialog"
        className="mt-auto inline-flex items-center gap-2 self-start pt-7 text-[12px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:text-accent-dark"
      >
        <span className="border-b border-ink/30 pb-1 transition-colors group-hover:border-accent">{service.cta}</span>
        <ArrowUpRight size={15} strokeWidth={1.5} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
      </button>
    </article>
  );
}
