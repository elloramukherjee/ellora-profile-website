import { services } from "@/data/services";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { ServiceCard } from "@/components/services/ServiceCard";
import { BookCallButton } from "@/components/ui/BookCallButton";

export function ServicesSection({ asPage = false }: { asPage?: boolean }) {
  return (
    <section id="services" className={`section bg-ivory ${asPage ? "pt-12 md:pt-16" : ""}`}>
      <div className="container">
        <SectionHeading
          as={asPage ? "h1" : "h2"}
          eyebrow="Services"
          title={
            <>
              Solutions That Help Your <em className="font-normal text-accent-dark">Business Grow.</em>
            </>
          }
          description="From building your digital presence to automating business operations, I help turn ideas into practical technology solutions."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => (
            <Reveal key={s.slug} delay={(i % 3) * 0.08} className="h-full">
              <ServiceCard slug={s.slug} />
            </Reveal>
          ))}
          <Reveal delay={0.16} className="h-full">
            <div className="flex h-full flex-col justify-between bg-beige p-7 md:p-8">
              <div>
                <p className="eyebrow">Not sure yet?</p>
                <h3 className="mt-4 text-[1.6rem] leading-tight">Have a different idea or a mix of these?</h3>
                <p className="mt-4 leading-relaxed text-ink/70">
                  Many projects combine a website, a CRM and some automation. Let&rsquo;s talk it through and shape the
                  right solution together.
                </p>
              </div>
              <div className="pt-7">
                <BookCallButton label="Book a Discovery Call" prefill={{ service: "other" }} />
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
