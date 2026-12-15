import { Bot, Database, LayoutTemplate, Workflow, Users } from "lucide-react";
import type { Service, ServiceSlug } from "@/types";

/** ✏️ Editable service catalogue. */
export const services: Service[] = [
  {
    slug: "web-development",
    number: "01",
    title: "Website Design & Web Applications",
    shortTitle: "Website Development",
    description:
      "Modern websites and custom web applications designed to improve your digital presence and customer experience.",
    deliverables: [
      "Business websites",
      "Landing pages",
      "Portfolio websites",
      "E-commerce websites",
      "Custom web applications",
      "Admin dashboards",
      "SaaS MVP development",
    ],
    cta: "Explore Website Solutions",
    icon: LayoutTemplate,
  },
  {
    slug: "crm-solutions",
    number: "02",
    title: "Website + CRM Solutions",
    shortTitle: "CRM Solutions",
    description:
      "Connect your website with a smart CRM system to manage leads, customers and business enquiries in one place.",
    deliverables: [
      "Website and CRM integration",
      "Lead management",
      "Customer databases",
      "Sales pipeline management",
      "Enquiry tracking",
      "Automated email & WhatsApp follow-ups",
      "Business dashboards",
    ],
    cta: "Explore CRM Solutions",
    icon: Users,
  },
  {
    slug: "ai-agents",
    number: "03",
    title: "AI Chat & WhatsApp Agents",
    shortTitle: "AI Agents",
    description:
      "Engage customers 24/7 with intelligent AI assistants that answer questions, qualify leads and automate conversations.",
    deliverables: [
      "Website AI chatbots",
      "WhatsApp AI agents",
      "Customer support agents",
      "Lead qualification",
      "Appointment booking",
      "Automated responses",
      "Business communication automation",
    ],
    cta: "Explore AI Agents",
    icon: Bot,
  },
  {
    slug: "rag-knowledge-agents",
    number: "04",
    title: "RAG Knowledge Agents",
    shortTitle: "RAG Knowledge Agents",
    description:
      "Transform your business documents and internal information into intelligent AI assistants that provide accurate, knowledge-based answers.",
    deliverables: [
      "PDF question-answering systems",
      "Business knowledge assistants",
      "Document-based AI search",
      "RAG architecture",
      "Internal knowledge bases",
      "AI-powered information retrieval",
    ],
    cta: "Explore Knowledge Agents",
    icon: Database,
  },
  {
    slug: "business-automation",
    number: "05",
    title: "Business Automation Workflows",
    shortTitle: "Automation",
    description:
      "Reduce repetitive work and improve productivity through intelligent automation workflows across email, WhatsApp and your business tools.",
    deliverables: [
      "n8n workflow automation",
      "Gmail automation",
      "WhatsApp automation",
      "CRM automation",
      "Document processing",
      "API integrations",
      "AI-powered workflows",
      "Business process automation",
    ],
    cta: "Explore Automation",
    icon: Workflow,
  },
];

export const serviceOptions: { value: ServiceSlug; label: string }[] = [
  ...services.map((s) => ({ value: s.slug, label: s.title })),
  { value: "other", label: "Something else / Not sure yet" },
];

export function serviceLabel(slug: string): string {
  return serviceOptions.find((o) => o.value === slug)?.label ?? slug;
}
