import type { Metadata } from "next";
import { AboutSection } from "@/components/sections/AboutSection";
import { SkillsSection } from "@/components/sections/SkillsSection";
import { PhilosophySection } from "@/components/sections/PhilosophySection";
import { CTABanner } from "@/components/sections/CTABanner";

export const metadata: Metadata = {
  title: "About",
  description:
    "Ellora is a software developer building modern web applications, CRM systems, AI assistants and business automation.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <AboutSection variant="page" />
      <SkillsSection />
      <PhilosophySection />
      <CTABanner />
    </>
  );
}
