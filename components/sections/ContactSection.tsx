import { Mail, MapPin, MessageCircle } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { BookingForm } from "@/components/forms/BookingForm";
import { siteConfig, whatsappLink } from "@/data/site";
import type { ServiceSlug } from "@/types";

const steps = [
  { n: "01", t: "Share your idea", b: "Tell me about your business and what you'd like to achieve." },
  { n: "02", t: "I'll be in touch", b: "I review every request personally and reply within 1–2 business days to confirm a time." },
  { n: "03", t: "Discovery call", b: "A relaxed, no-obligation conversation about your goals and the best way forward." },
];

export function ContactSection({ asPage = false, defaultService }: { asPage?: boolean; defaultService?: ServiceSlug }) {
  const HeadingTag = asPage ? "h1" : "h2";
  const wa = whatsappLink();

  return (
    <section id="contact" className={`section bg-ivory ${asPage ? "pt-12 md:pt-16" : ""}`}>
      <div className="container grid gap-10 lg:grid-cols-12 lg:gap-14">
        <Reveal className="lg:col-span-5">
          <p className="eyebrow">Book a call</p>
          <HeadingTag className="mt-4 text-4xl leading-[1.06] md:text-[2.9rem]">
            Let&rsquo;s Talk About Your <em className="font-normal text-accent-dark">Next Project.</em>
          </HeadingTag>
          <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
            Have an idea, a business challenge or an automation requirement? Let&rsquo;s discuss how technology can help.
          </p>

          <ol className="mt-8 space-y-5">
            {steps.map((s) => (
              <li key={s.n} className="flex gap-5">
                <span className="font-serif text-2xl text-accent">{s.n}</span>
                <div>
                  <p className="font-medium">{s.t}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted">{s.b}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-8 space-y-3 border-t border-line pt-6 text-[15px]">
            <a href={`mailto:${siteConfig.contact.email}`} className="flex items-center gap-3 text-ink hover:text-accent-dark">
              <Mail size={17} strokeWidth={1.4} className="text-accent-dark" aria-hidden />
              {siteConfig.contact.email}
            </a>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-ink hover:text-accent-dark">
                <MessageCircle size={17} strokeWidth={1.4} className="text-accent-dark" aria-hidden />
                Message on WhatsApp
              </a>
            )}
            <p className="flex items-start gap-3 text-ink">
              <MapPin size={17} strokeWidth={1.4} className="mt-[3px] shrink-0 text-accent-dark" aria-hidden />
              <span>
                {siteConfig.contact.location}
                <span className="block text-[14px] text-muted">{siteConfig.contact.locationNote}</span>
              </span>
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.1} className="lg:col-span-7">
          <div className="border border-line bg-white p-6 shadow-soft sm:p-8 md:p-10">
            <BookingForm idPrefix="contact" defaultService={defaultService} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
