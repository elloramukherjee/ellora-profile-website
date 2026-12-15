import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { LinkButton } from "@/components/ui/Button";
import { BookCallButton } from "@/components/ui/BookCallButton";
import { ProfilePhoto } from "./ProfilePhoto";

const paragraphs: React.ReactNode[] = [
  <>
    I&rsquo;m a technology professional with <strong className="font-medium text-ink">24 years of experience in the IT industry</strong>,
    passionate about solving business challenges through technology and building meaningful digital experiences.
  </>,
  "Throughout my career, I've gained experience in software development, application engineering, database technologies and modern web solutions. My journey has been driven by curiosity, continuous learning and the belief that technology should make businesses simpler, smarter and more efficient.",
  "Today, I'm bringing together my extensive IT experience and passion for innovation to build modern websites, web applications and AI-powered business solutions.",
];

export function AboutSection({ variant = "home" }: { variant?: "home" | "page" }) {
  const isPage = variant === "page";
  const HeadingTag = isPage ? "h1" : "h2";

  return (
    <section id="about" className={`section ${isPage ? "bg-ivory pt-12 md:pt-16" : "bg-white"}`}>
      <div className="container grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
        <Reveal className="lg:col-span-4">
          <ProfilePhoto priority={isPage} />
        </Reveal>

        <div className="lg:col-span-8">
          <Reveal>
            <p className="eyebrow">About me</p>
            <HeadingTag className="mt-4 text-4xl leading-[1.05] md:text-[3.2rem]">
              Hello, I&rsquo;m <em className="font-normal text-accent-dark">Ellora.</em>
            </HeadingTag>
            <p className="mt-3 font-serif text-xl italic text-ink/80">
              24 Years of Technology Experience. A Passion for Building What&rsquo;s Next.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="mt-6 space-y-4 text-base leading-[1.75] text-muted">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </Reveal>
          <Reveal delay={0.2} className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            {isPage ? (
              <BookCallButton label="Book a Free Discovery Call" />
            ) : (
              <>
                <LinkButton href="/about" variant="outline">
                  More about me
                  <ArrowRight size={16} strokeWidth={1.5} className="transition-transform group-hover:translate-x-1" aria-hidden />
                </LinkButton>
                <BookCallButton label="Let's Build Something Together" variant="ghost" />
              </>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
