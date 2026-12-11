import { Briefcase, Cpu, Layers, MessageSquare, Puzzle, Rocket, Sparkles } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";

const reasons = [
  { icon: Briefcase, title: "Business-focused development", body: "Solutions designed around your goals, customers and day-to-day operations." },
  { icon: Puzzle, title: "Custom-built solutions", body: "No one-size-fits-all templates — each build fits how your business actually works." },
  { icon: Cpu, title: "Modern technology", body: "Current, well-supported frameworks like Next.js, Node.js and MongoDB." },
  { icon: Sparkles, title: "Practical AI integration", body: "AI where it adds real value, grounded in your own data and processes." },
  { icon: MessageSquare, title: "Clear communication", body: "Plain-language updates, transparent scope, and no technical jargon walls." },
  { icon: Layers, title: "Scalable architecture", body: "Foundations that can grow with your business instead of holding it back." },
  { icon: Rocket, title: "End-to-end implementation", body: "From first conversation to design, development, deployment and support." },
];

export function WhyMeSection() {
  return (
    <section className="section bg-white">
      <div className="container grid gap-10 lg:grid-cols-12">
        <Reveal className="lg:col-span-4">
          <div className="lg:sticky lg:top-32">
            <p className="eyebrow">Why work with me</p>
            <h2 className="mt-4 text-4xl leading-[1.08] md:text-[2.9rem]">
              Thoughtful technology, <em className="font-normal text-accent-dark">built for you.</em>
            </h2>
            <p className="mt-6 leading-relaxed text-muted">
              Working directly with one developer means a single point of contact who understands both your business and
              the technology.
            </p>
          </div>
        </Reveal>
        <ul className="grid gap-x-10 sm:grid-cols-2 lg:col-span-8">
          {reasons.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="border-t border-line py-6">
              <Reveal delay={(i % 2) * 0.08} className="flex gap-5">
                <Icon size={22} strokeWidth={1.2} className="mt-1 shrink-0 text-accent-dark" aria-hidden />
                <div>
                  <h3 className="text-[1.4rem]">{title}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{body}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
