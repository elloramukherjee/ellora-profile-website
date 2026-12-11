import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { LinkButton } from "@/components/ui/Button";
import { BookCallButton } from "@/components/ui/BookCallButton";
import { ProfilePhoto } from "./ProfilePhoto";

const paragraphs = [
  "I'm a software developer passionate about building practical digital solutions that help businesses grow.",
  "My interests include modern web application development, CRM systems, AI-powered assistants, knowledge management solutions and intelligent business automation.",
  "I enjoy understanding business challenges, breaking complex requirements into manageable solutions, and building applications that deliver real business value.",
  "My approach combines technical thinking, analytical problem-solving and a strong focus on user experience.",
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
              Developer. Problem Solver. AI Automation Enthusiast.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="mt-6 space-y-4 text-base leading-[1.75] text-muted">
            {(isPage ? paragraphs : paragraphs.slice(0, 3)).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Reveal>
          <Reveal delay={0.2} className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            {isPage ? (
              <BookCallButton label="Let's Build Something Together" />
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
