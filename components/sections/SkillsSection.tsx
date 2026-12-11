import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

const groups = [
  { title: "Frontend", items: ["React.js", "Next.js", "JavaScript", "TypeScript", "HTML", "CSS", "Tailwind CSS"] },
  { title: "Backend", items: ["Node.js", "Express.js", "REST APIs"] },
  { title: "Database", items: ["MongoDB", "SQL", "PostgreSQL"] },
  { title: "AI & Automation", items: ["OpenAI API", "Gemini API", "LLM Applications", "RAG", "AI Chatbots", "n8n"] },
  { title: "DevOps", items: ["Docker", "Kubernetes", "Railway", "Cloud Deployment"] },
];

export function SkillsSection() {
  return (
    <section className="section bg-white">
      <div className="container">
        <SectionHeading
          eyebrow="Technical expertise"
          title={<>The tools I build with.</>}
          description="A modern, practical stack for building fast websites, reliable web applications and intelligent AI-powered systems."
        />
        <div className="mt-10 grid border-t border-line md:grid-cols-2 lg:grid-cols-5">
          {groups.map((g, i) => (
            <Reveal
              key={g.title}
              delay={i * 0.06}
              className="border-b border-line py-6 md:px-6 lg:border-b-0 lg:border-r lg:py-8 lg:first:pl-0 lg:last:border-r-0"
            >
              <p className="text-[11px] font-medium uppercase tracking-widest2 text-accent-dark">
                0{i + 1} — {g.title}
              </p>
              <ul className="mt-4 space-y-2">
                {g.items.map((s) => (
                  <li key={s} className="font-serif text-lg text-ink">
                    {s}
                  </li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
