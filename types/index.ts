import type { LucideIcon } from "lucide-react";

export const SERVICE_SLUGS = [
  "web-development",
  "crm-solutions",
  "ai-agents",
  "rag-knowledge-agents",
  "business-automation",
  "other",
] as const;

export type ServiceSlug = (typeof SERVICE_SLUGS)[number];

export interface Service {
  slug: Exclude<ServiceSlug, "other">;
  number: string;
  title: string;
  shortTitle: string;
  description: string;
  deliverables: string[];
  cta: string;
  icon: LucideIcon;
}

export type ProjectCategory = "Websites" | "Web Applications" | "AI Solutions" | "Automation";

export type ProjectStatus = "Live Demo" | "In Development" | "Concept / Demo";

export interface Project {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  categories: ProjectCategory[];
  tech: string[];
  status: ProjectStatus;
  image: string;
  /** Optional short muted preview video (shown instead of the image, with `image` as its poster). */
  video?: string;
  liveUrl?: string;
  githubUrl?: string;
}

export interface Testimonial {
  quote: string;
  name: string;
  role: string;
  company?: string;
}

export type BookingStatus = "Pending" | "Confirmed" | "Completed" | "Cancelled";
