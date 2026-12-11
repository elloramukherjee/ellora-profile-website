import type { Project, ProjectCategory } from "@/types";

/**
 * ✏️ Editable portfolio data.
 *
 * To add a project:
 *  1. Put a screenshot in /public/images/projects/ (1600×1000 recommended, .jpg/.png/.webp/.svg)
 *     Optional: a short muted .mp4 in /public/videos/ (16:10, ~10 s, under ~1.5 MB) as `video`;
 *     the image is then used as its poster.
 *  2. Add an entry below. Leave liveUrl / githubUrl undefined to hide those buttons.
 *
 * Descriptions are sample copy — replace with your own wording.
 * Status labels make clear which projects are demos or still in development.
 */
export const projects: Project[] = [
  {
    slug: "bookmystay",
    title: "BookMyStay",
    subtitle: "Hospitality Booking & Management Platform",
    description:
      "A direct-booking platform for independent hotels and homestays — property discovery, room booking with transparent GST pricing, guest booking lookup and a staff desk for managing reservations.",
    categories: ["Web Applications", "Websites"],
    tech: ["Next.js", "TypeScript", "Node.js", "MongoDB", "Tailwind CSS"],
    status: "Live Demo",
    image: "/images/projects/bookmystay-poster.jpg",
    video: "/videos/bookmystay.mp4",
    liveUrl: "https://bookmystay-app-production.up.railway.app/",
    githubUrl: undefined,
  },
  {
    slug: "nivasa",
    title: "Nivasa",
    subtitle: "3D Interior Design Experience",
    description:
      "A luxury interior-architecture studio website built around an interactive 3D concept villa — visitors switch lighting moods, camera views and an exploded section to explore materials and design details.",
    categories: ["Websites", "Web Applications"],
    tech: ["React", "Three.js", "JavaScript", "CSS"],
    status: "Live Demo",
    image: "/images/projects/nivasa-poster.jpg",
    video: "/videos/nivasa.mp4",
    liveUrl: "https://nivasa-3d-interiors-production.up.railway.app/",
    githubUrl: undefined,
  },
  {
    slug: "smartkhata-ai",
    title: "SmartKhata AI",
    subtitle: "AI-Powered Business Solution",
    description:
      "An AI-powered bookkeeping platform for small businesses — recording transactions, tracking customer dues and partial payments, and asking questions about business data in plain language.",
    categories: ["AI Solutions", "Web Applications"],
    tech: ["Next.js", "Gemini API", "Node.js", "MongoDB"],
    status: "Live Demo",
    image: "/images/projects/smartkhata-poster.jpg",
    video: "/videos/smartkhata.mp4",
    liveUrl: "https://smartkhata-ai-production.up.railway.app/",
    githubUrl: undefined,
  },
  {
    slug: "ai-automation-workflows",
    title: "AI Automation Workflows",
    subtitle: "AI Gmail Inbox Triage Assistant",
    description:
      "An n8n workflow that reads every new email, skips ones already handled, uses AI to classify and prioritise it, applies Gmail labels, saves a suggested reply as a draft for review and logs each result to Google Sheets.",
    categories: ["Automation", "AI Solutions"],
    tech: ["n8n", "Gmail API", "OpenAI API", "Google Sheets"],
    status: "Concept / Demo",
    image: "/images/projects/automation-poster.jpg",
    video: "/videos/automation.mp4",
    // Reference: n8n workflow "AI Gmail Inbox Triage Assistant"
    // https://elloramuk.app.n8n.cloud/workflow/bCfA0WfmA9khVDuG (editor link, needs n8n login, so not shown to visitors)
    liveUrl: undefined,
    githubUrl: undefined,
  },
];

export const projectFilters: ("All" | ProjectCategory)[] = [
  "All",
  "Websites",
  "Web Applications",
  "AI Solutions",
  "Automation",
];
