"use client";

import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { GithubIcon as Github } from "@/components/ui/BrandIcons";
import { ProjectVideo } from "./ProjectVideo";
import type { Project, ServiceSlug } from "@/types";
import { useEnquiry } from "@/components/layout/EnquiryContext";

function relatedService(p: Project): ServiceSlug {
  if (p.categories.includes("Automation")) return "business-automation";
  if (p.categories.includes("AI Solutions")) return "ai-agents";
  return "web-development";
}

export function ProjectCard({ project }: { project: Project }) {
  const { openEnquiry } = useEnquiry();
  const viewUrl = project.liveUrl ?? project.githubUrl;

  return (
    <article className="group flex h-full flex-col">
      <div className="relative aspect-[16/10] overflow-hidden border border-line bg-beige">
        {project.video ? (
          <ProjectVideo
            src={project.video}
            poster={project.image}
            label={`${project.title} — ${project.subtitle} walkthrough`}
          />
        ) : (
        <Image
          src={project.image}
          alt={`${project.title} — ${project.subtitle} preview`}
          fill
          sizes="(min-width: 1024px) 600px, 100vw"
          unoptimized={project.image.endsWith(".svg")}
          className="object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
        />
        )}
        <span className="absolute left-4 top-4 bg-white/95 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-ink">
          {project.status}
        </span>
      </div>
      <div className="flex flex-1 flex-col pt-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-accent-dark">
          {project.categories.join(" · ")}
        </p>
        <h3 className="mt-2 text-[1.75rem] leading-tight">{project.title}</h3>
        <p className="mt-1 font-serif text-lg italic text-ink/70">{project.subtitle}</p>
        <p className="mt-4 leading-relaxed text-muted">{project.description}</p>
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Technology stack">
          {project.tech.map((t) => (
            <li key={t} className="border border-line px-2.5 py-1 text-[12px] text-ink/75">
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap items-center gap-x-7 gap-y-3 pt-6 text-[12px] font-medium uppercase tracking-[0.16em]">
          {viewUrl ? (
            <a
              href={viewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border-b border-ink pb-1 transition-colors hover:border-accent hover:text-accent-dark"
            >
              View Project <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden />
            </a>
          ) : (
            <span className="text-muted">Demo link coming soon</span>
          )}
          {project.liveUrl && project.githubUrl && (
            <a
              href={project.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-muted transition-colors hover:text-ink"
            >
              <Github size={14} strokeWidth={1.5} aria-hidden /> Code
            </a>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() =>
              openEnquiry({
                service: relatedService(project),
                projectDescription: `I'm interested in a project similar to ${project.title} (${project.subtitle}). `,
              })
            }
            className="text-muted transition-colors hover:text-accent-dark"
          >
            Enquire about similar
          </button>
        </div>
      </div>
    </article>
  );
}
