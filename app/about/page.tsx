import type { Metadata } from "next";
import { AboutSection } from "@/components/sections/AboutSection";
import { AboutStory } from "@/components/sections/AboutStory";
import { SkillsSection } from "@/components/sections/SkillsSection";
import { PhilosophySection } from "@/components/sections/PhilosophySection";
import { CTABanner } from "@/components/sections/CTABanner";

export const metadata: Metadata = {
  title: "About",
  description:
    "Ellora is a technology professional with 24 years of IT experience, building modern websites, web applications and AI-powered business solutions.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <AboutSection variant="page" />
      <AboutStory />
      <SkillsSection />
      <PhilosophySection />
      <CTABanner
        title="Let's Build Something Together"
        body="Whether you need a professional website, a custom web application, an AI-powered assistant or an automated business workflow, I'd love to explore how we can bring your ideas to life."
        closing="Let's turn your ideas into intelligent digital solutions."
      />
    </>
  );
}
