import { SectionHeading } from "@/components/ui/SectionHeading";
import { PortfolioGrid } from "@/components/portfolio/PortfolioGrid";

export function PortfolioSection({ asPage = false }: { asPage?: boolean }) {
  return (
    <section id="portfolio" className={`section bg-white ${asPage ? "pt-12 md:pt-16" : ""}`}>
      <div className="container">
        <SectionHeading
          as={asPage ? "h1" : "h2"}
          eyebrow="Portfolio"
          title={
            <>
              Selected Work &amp; <em className="font-normal text-accent-dark">Digital Experiences.</em>
            </>
          }
          description="A selection of projects, demos and works in progress across websites, web applications, AI and automation. Each card notes whether it is live, a demo, or still in development."
        />
        <div className="mt-10">
          <PortfolioGrid />
        </div>
      </div>
    </section>
  );
}
