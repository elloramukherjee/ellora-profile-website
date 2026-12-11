/**
 * Central site configuration.
 * ✏️  Edit contact details and social URLs here — they are used across the site.
 * Values from NEXT_PUBLIC_* env vars take precedence when set.
 */
export const siteConfig = {
  name: "Ellora",
  brand: "ELLORA",
  tagline: "Digital Experiences. Intelligent Solutions. Business Growth.",
  positioning: "Web Development | AI Solutions | Business Automation",
  description:
    "Ellora is a software developer building modern websites, web applications, AI agents and business automation workflows that help businesses grow.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  contact: {
    // Public contact email shown on the site (not the Gmail API account).
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "elloram.march@gmail.com",
    // International format without "+" or spaces, e.g. 919876543210
    whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "",
    // Shown in the contact section and footer, and used in search-engine data.
    location: "Old Madras Road, Bangalore, India",
    locationNote: "Working with clients in Bangalore and remotely worldwide",
  },
  social: {
    linkedin: process.env.NEXT_PUBLIC_LINKEDIN_URL || "https://www.linkedin.com/in/ellora-mukherjee-10817132/",
  },
  nav: [
    { label: "Home", href: "/" },
    { label: "About", href: "/about" },
    { label: "Services", href: "/services" },
    { label: "Portfolio", href: "/portfolio" },
    { label: "Process", href: "/#process" },
    { label: "Contact", href: "/contact" },
  ],
};

export function whatsappLink(message = "Hi Ellora, I'd like to discuss a project.") {
  if (!siteConfig.contact.whatsapp) return null;
  return `https://wa.me/${siteConfig.contact.whatsapp}?text=${encodeURIComponent(message)}`;
}
