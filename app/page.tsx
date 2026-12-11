import { Hero } from "@/components/sections/Hero";
import { ExpertiseStrip } from "@/components/sections/ExpertiseStrip";
import { AboutSection } from "@/components/sections/AboutSection";
import { ServicesSection } from "@/components/sections/ServicesSection";
import { PortfolioSection } from "@/components/sections/PortfolioSection";
import { ProcessSection } from "@/components/sections/ProcessSection";
import { WhyMeSection } from "@/components/sections/WhyMeSection";
import { TestimonialsSection } from "@/components/sections/TestimonialsSection";
import { ContactSection } from "@/components/sections/ContactSection";
import { siteConfig } from "@/data/site";

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: "Ellora",
    description: siteConfig.description,
    url: siteConfig.url,
    image: `${siteConfig.url}/images/profile.jpg`,
    founder: { "@type": "Person", name: "Ellora", jobTitle: "Software Developer & AI Automation Consultant" },
    address: {
      "@type": "PostalAddress",
      streetAddress: "Old Madras Road",
      addressLocality: "Bangalore",
      addressRegion: "Karnataka",
      addressCountry: "IN",
    },
    areaServed: ["Bangalore", "Worldwide"],
    serviceType: ["Web Development", "CRM Solutions", "AI Agents", "RAG Knowledge Systems", "Business Automation"],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero />
      <ExpertiseStrip />
      <AboutSection />
      <ServicesSection />
      <PortfolioSection />
      <ProcessSection />
      <WhyMeSection />
      <TestimonialsSection />
      <ContactSection />
    </>
  );
}
