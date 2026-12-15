import { Reveal } from "@/components/ui/Reveal";
import { BookCallButton } from "@/components/ui/BookCallButton";

export function CTABanner({
  title = "Let's Build Something Together.",
  body = "Tell me about your business and what you'd like to achieve. The first conversation is free and there's no obligation.",
  closing,
}: {
  title?: string;
  body?: string;
  closing?: string;
}) {
  return (
    <section className="bg-ink text-white">
      <div className="container py-16 text-center md:py-20">
        <Reveal>
          <p className="eyebrow justify-center !text-accent-light before:!bg-accent-light">Free discovery call</p>
          <h2 className="mx-auto mt-5 max-w-3xl text-4xl leading-[1.08] !text-white md:text-5xl">{title}</h2>
          <p className="mx-auto mt-6 max-w-xl leading-relaxed text-white/70">{body}</p>
          {closing && <p className="mx-auto mt-4 max-w-xl font-serif text-2xl italic text-accent-light">{closing}</p>}
          <div className="mt-8 flex justify-center">
            <BookCallButton variant="light" size="lg" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
