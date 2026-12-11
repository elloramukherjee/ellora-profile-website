"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { projects, projectFilters } from "@/data/projects";
import { ProjectCard } from "./ProjectCard";

export function PortfolioGrid({ limit }: { limit?: number }) {
  const [filter, setFilter] = useState<(typeof projectFilters)[number]>("All");
  const filtered = projects.filter((p) => filter === "All" || p.categories.includes(filter));
  const visible = limit ? filtered.slice(0, limit) : filtered;

  return (
    <div>
      <div role="group" aria-label="Filter projects by category" className="-mx-1 flex flex-wrap gap-2">
        {projectFilters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`h-10 border px-5 text-[12px] font-medium uppercase tracking-[0.14em] transition-colors ${
              filter === f ? "border-ink bg-ink text-white" : "border-line bg-white text-muted hover:border-ink/40 hover:text-ink"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <p className="sr-only" aria-live="polite">
        Showing {visible.length} project{visible.length === 1 ? "" : "s"}
      </p>

      <motion.div layout className="mt-8 grid gap-x-8 gap-y-12 md:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {visible.map((p) => (
            <motion.div
              key={p.slug}
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <ProjectCard project={p} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
      {visible.length === 0 && <p className="mt-12 text-muted">No projects in this category yet — check back soon.</p>}
    </div>
  );
}
