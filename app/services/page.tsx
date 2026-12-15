import type { Metadata } from "next";
import { ServicesSection } from "@/components/sections/ServicesSection";
import { ProcessSection } from "@/components/sections/ProcessSection";
import { CTABanner } from "@/components/sections/CTABanner";

export const metadata: Metadata = {
  title: "Services",
  description:
    "Website design and web applications, website + CRM solutions, AI chat and WhatsApp agents, RAG knowledge agents and business and WhatsApp automation workflows.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <ServicesSection asPage />
      <ProcessSection />
      <CTABanner title="Ready to explore what's possible?" />
    </>
  );
}
