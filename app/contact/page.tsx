import type { Metadata } from "next";
import { ContactSection } from "@/components/sections/ContactSection";
import { SERVICE_SLUGS, type ServiceSlug } from "@/types";

export const metadata: Metadata = {
  title: "Book a Free Discovery Call",
  description: "Tell me about your project and request a free, no-obligation discovery call.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage({ searchParams }: { searchParams: { service?: string } }) {
  const s = searchParams.service;
  const defaultService = s && (SERVICE_SLUGS as readonly string[]).includes(s) ? (s as ServiceSlug) : undefined;
  return <ContactSection asPage defaultService={defaultService} />;
}
