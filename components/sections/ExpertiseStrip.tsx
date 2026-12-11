import { Bot, Database, LayoutTemplate, Users, Workflow } from "lucide-react";

const items = [
  { label: "Web Development", icon: LayoutTemplate },
  { label: "CRM Solutions", icon: Users },
  { label: "AI Agents", icon: Bot },
  { label: "RAG Knowledge Systems", icon: Database },
  { label: "Business Automation", icon: Workflow },
];

export function ExpertiseStrip() {
  return (
    <section aria-label="Areas of expertise" className="border-y border-line bg-white">
      <ul className="container grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {items.map(({ label, icon: Icon }, i) => (
          <li
            key={label}
            className={`flex items-center justify-center gap-3 px-3 py-7 text-center text-[13px] tracking-[0.04em] text-ink/80 lg:border-l lg:border-line lg:first:border-l-0 ${
              i === 4 ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <Icon size={17} strokeWidth={1.3} className="shrink-0 text-accent-dark" aria-hidden />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
