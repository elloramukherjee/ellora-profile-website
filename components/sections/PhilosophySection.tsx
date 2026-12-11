import { Reveal } from "@/components/ui/Reveal";

const principles = [
  {
    title: "Business first",
    body: "Technology is a means, not the goal. Every decision starts with the problem you need solved and the outcome you want.",
  },
  {
    title: "Simple over clever",
    body: "Clear architecture and readable code make solutions easier to maintain, extend and hand over.",
  },
  {
    title: "Thoughtful experience",
    body: "Interfaces should feel effortless — for your customers and for the team who uses the system every day.",
  },
  {
    title: "Practical AI",
    body: "AI is applied where it genuinely saves time or improves answers — grounded in your data, with sensible guardrails.",
  },
];

export function PhilosophySection() {
  return (
    <section className="section bg-ivory">
      <div className="container grid gap-10 lg:grid-cols-12">
        <Reveal className="lg:col-span-5">
          <p className="eyebrow">Development philosophy</p>
          <blockquote className="mt-6 font-serif text-3xl italic leading-[1.2] text-ink md:text-[2.6rem]">
            &ldquo;Good software quietly removes friction, so people can focus on the work that matters.&rdquo;
          </blockquote>
        </Reveal>
        <div className="grid gap-px bg-line sm:grid-cols-2 lg:col-span-7">
          {principles.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.08} className="bg-ivory p-7">
              <p className="font-sans text-[11px] tracking-[0.2em] text-accent-dark">0{i + 1}</p>
              <h3 className="mt-4 text-2xl">{p.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{p.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
