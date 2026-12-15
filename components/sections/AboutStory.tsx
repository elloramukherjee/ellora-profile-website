import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { services } from "@/data/services";

/** ✏️ About page: What I Do, My Approach and What Drives Me. */
const whatIDo: Record<string, string> = {
  "web-development": "Creating modern, responsive and engaging digital experiences.",
  "crm-solutions": "Helping businesses capture leads, manage customers and streamline sales processes.",
  "ai-agents": "Building intelligent assistants that automate customer interactions and improve engagement.",
  "rag-knowledge-agents": "Turning business documents and knowledge into intelligent, searchable AI assistants.",
  "business-automation": "Connecting applications and automating repetitive tasks using AI and tools like n8n.",
};

export function AboutStory() {
  return (
    <>
      <section className="section bg-white">
        <div className="container">
          <Reveal className="max-w-3xl">
            <p className="eyebrow">Services</p>
            <h2 className="mt-4 text-[2.1rem] leading-[1.08] sm:text-4xl md:text-[2.9rem]">What I Do</h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
              I help businesses transform their ideas and operational challenges into practical technology solutions through:
            </p>
          </Reveal>
          <ul className="mt-10 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
            {services.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.slug} className="bg-white">
                  <Reveal delay={i * 0.06} className="h-full">
                    <Link href={`/services#${s.slug}`} className="group flex h-full flex-col p-6 transition-colors hover:bg-ivory">
                      <span className="flex h-11 w-11 items-center justify-center border border-line bg-ivory text-accent-dark">
                        <Icon size={18} strokeWidth={1.5} aria-hidden />
                      </span>
                      <h3 className="mt-5 text-[1.35rem] leading-snug">{s.title}</h3>
                      <p className="mt-3 flex-1 text-[15px] leading-relaxed text-muted">{whatIDo[s.slug]}</p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-[12px] uppercase tracking-[0.16em] text-ink/70 group-hover:text-ink">
                        Learn more <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden />
                      </span>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="section bg-ivory">
        <div className="container grid gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <p className="eyebrow">How I work</p>
            <h2 className="mt-4 text-[2.1rem] leading-[1.08] sm:text-4xl">My Approach</h2>
            <p className="mt-5 font-serif text-2xl italic leading-snug text-ink/85">
              I believe great technology starts with understanding the problem.
            </p>
            <div className="mt-5 space-y-4 text-base leading-[1.75] text-muted">
              <p>
                My approach is collaborative and detail-oriented. I break complex requirements into manageable tasks, explore
                practical solutions and focus on building applications that are reliable, scalable and user-friendly.
              </p>
              <p>
                With 24 years of IT experience behind me, I bring a combination of technical knowledge, analytical thinking and a
                forward-looking approach to every project.
              </p>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="eyebrow">Motivation</p>
            <h2 className="mt-4 text-[2.1rem] leading-[1.08] sm:text-4xl">What Drives Me</h2>
            <p className="mt-5 font-serif text-2xl italic leading-snug text-ink/85">Technology never stands still, and neither do I.</p>
            <p className="mt-5 text-base leading-[1.75] text-muted">
              I&rsquo;m continuously exploring modern development frameworks, AI technologies, automation platforms and innovative
              ways to solve real-world business problems.
            </p>
            <blockquote className="mt-8 border-l-2 border-accent bg-white px-6 py-5">
              <p className="text-base font-medium leading-[1.7] text-ink">
                My mission is simple: Build meaningful digital solutions that help businesses work smarter, serve customers better
                and grow with confidence.
              </p>
            </blockquote>
          </Reveal>
        </div>
      </section>
    </>
  );
}
