import type { Metadata } from "next";
import { PortfolioSection } from "@/components/sections/PortfolioSection";
import { CTABanner } from "@/components/sections/CTABanner";

export const metadata: Metadata = {
  title: "Portfolio",
  description: "Selected work and digital experiences — websites, web applications, AI solutions and automation by Ellora.",
  alternates: { canonical: "/portfolio" },
};

export default function PortfolioPage() {
  return (
    <>
      <PortfolioSection asPage />
      <CTABanner title="Have a project like these in mind?" />
    </>
  );
}
