import { Quote } from "lucide-react";
import { testimonials } from "@/data/testimonials";
import { Reveal } from "@/components/ui/Reveal";
import { BookCallButton } from "@/components/ui/BookCallButton";

/**
 * Shows real testimonials from data/testimonials.ts.
 * While that list is empty, shows an honest invitation instead — no invented quotes.
 */
export function TestimonialsSection() {
  if (testimonials.length === 0) {
    return (
      <section aria-labelledby="testimonials-title" className="section relative overflow-hidden bg-ink text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-0 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: "radial-gradient(closest-side, rgba(180,154,114,0.28), transparent)" }}
        />
        <Reveal className="container relative max-w-3xl text-center">
          <Quote size={34} strokeWidth={1} className="mx-auto text-accent" aria-hidden />
          <p className="eyebrow mt-8 justify-center !text-accent-light">Client stories</p>
          <h2 id="testimonials-title" className="mt-4 text-3xl leading-tight !text-white md:text-[2.6rem]">
            Let&rsquo;s turn your vision into our <em className="font-normal text-accent-light">next featured success</em>.
          </h2>
          <p className="mx-auto mt-6 max-w-xl leading-relaxed text-white/70">
            I&rsquo;m building long-term relationships with businesses that want practical, well-crafted technology. If
            that sounds like you, I&rsquo;d love to hear what you&rsquo;re working on.
          </p>
          <div className="mt-8 flex justify-center">
            <BookCallButton label="Start a Conversation" variant="light" />
          </div>
        </Reveal>
      </section>
    );
  }

  return (
    <section aria-labelledby="testimonials-title" className="section bg-beige/60">
      <div className="container">
        <Reveal className="max-w-3xl">
          <p className="eyebrow">Client stories</p>
          <h2 id="testimonials-title" className="mt-6 text-5xl leading-[1.05]">
            Kind words from <em className="font-normal text-accent-dark">clients.</em>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map((t, i) => (
            <Reveal key={t.name + i} delay={i * 0.08}>
              <figure className="flex h-full flex-col bg-white p-9">
                <Quote size={26} strokeWidth={1} className="text-accent" aria-hidden />
                <blockquote className="mt-6 flex-1 font-serif text-xl leading-relaxed">{t.quote}</blockquote>
                <figcaption className="mt-8 border-t border-line pt-5 text-sm">
                  <span className="font-medium">{t.name}</span>
                  <span className="block text-muted">
                    {t.role}
                    {t.company ? `, ${t.company}` : ""}
                  </span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
