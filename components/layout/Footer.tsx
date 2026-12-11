import Link from "next/link";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { LinkedinIcon as Linkedin } from "@/components/ui/BrandIcons";
import { LogoMark } from "@/components/navigation/LogoMark";
import { siteConfig, whatsappLink } from "@/data/site";
import { services } from "@/data/services";

export function Footer() {
  const wa = whatsappLink();
  const socials = [
    { label: "LinkedIn", href: siteConfig.social.linkedin, icon: Linkedin },
    { label: "Email", href: `mailto:${siteConfig.contact.email}`, icon: Mail },
    ...(wa ? [{ label: "WhatsApp", href: wa, icon: MessageCircle }] : []),
  ];

  return (
    <footer className="border-t border-line bg-ivory">
      <div className="container grid gap-10 py-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="flex items-center gap-3 font-serif text-3xl tracking-[0.32em]">
            <LogoMark size={40} />
            ELLORA
          </p>
          <p className="mt-6 max-w-sm font-serif text-xl italic leading-snug text-ink/80">
            Building digital experiences and intelligent solutions for growing businesses.
          </p>
          <ul className="mt-8 flex gap-3">
            {socials.map(({ label, href, icon: Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  target={href.startsWith("http") ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex h-11 w-11 items-center justify-center border border-line bg-white text-ink transition-colors hover:border-accent hover:text-accent-dark"
                >
                  <Icon size={17} strokeWidth={1.4} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
          <a
            href={`mailto:${siteConfig.contact.email}`}
            className="mt-6 inline-block text-[15px] text-ink underline decoration-line underline-offset-4 transition-colors hover:text-accent-dark hover:decoration-accent"
          >
            {siteConfig.contact.email}
          </a>
          <p className="mt-3 flex items-center gap-2 text-[15px] text-muted">
            <MapPin size={15} strokeWidth={1.4} className="text-accent-dark" aria-hidden />
            {siteConfig.contact.location}
          </p>
        </div>

        <nav aria-label="Footer navigation" className="md:col-span-3">
          <p className="text-[11px] font-medium uppercase tracking-widest2 text-accent-dark">Navigate</p>
          <ul className="mt-6 space-y-3 text-[15px]">
            {[
              ["About", "/about"],
              ["Services", "/services"],
              ["Portfolio", "/portfolio"],
              ["Contact", "/contact"],
            ].map(([label, href]) => (
              <li key={href}>
                <Link href={href} className="text-muted transition-colors hover:text-ink">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-4">
          <p className="text-[11px] font-medium uppercase tracking-widest2 text-accent-dark">Services</p>
          <ul className="mt-6 space-y-3 text-[15px]">
            {services.map((s) => (
              <li key={s.slug}>
                <Link href={`/services#${s.slug}`} className="text-muted transition-colors hover:text-ink">
                  {s.shortTitle}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="container flex flex-col gap-4 py-7 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Ellora. All rights reserved.</p>
          <div className="flex gap-6">
            <Link href="/privacy" className="hover:text-ink">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
