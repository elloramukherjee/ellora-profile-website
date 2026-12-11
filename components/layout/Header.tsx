"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { siteConfig } from "@/data/site";
import { Logo } from "@/components/navigation/Logo";
import { MobileMenu } from "@/components/navigation/MobileMenu";
import { BookCallButton } from "@/components/ui/BookCallButton";

export function Header() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);
  const close = useCallback(() => setMenuOpen(false), []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : !href.includes("#") && pathname.startsWith(href);

  return (
    <>
    <header
      className={`sticky top-0 z-50 transition-all duration-500 ${
        scrolled || menuOpen ? "border-b border-line bg-white/90 backdrop-blur-md" : "border-b border-transparent bg-ivory"
      }`}
    >
      <div className="container flex h-[68px] items-center justify-between gap-6">
        <Logo />

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-9">
            {siteConfig.nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`relative text-[13px] tracking-[0.06em] transition-colors hover:text-ink after:absolute after:-bottom-1.5 after:left-0 after:h-px after:bg-accent after:transition-all after:duration-300 hover:after:w-full ${
                    isActive(item.href) ? "text-ink after:w-full" : "text-muted after:w-0"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-3">
          <BookCallButton label="Book a Discovery Call" size="sm" className="hidden sm:inline-flex" icon={false} />
          <button
            type="button"
            className="-mr-2 inline-flex h-11 w-11 items-center justify-center text-ink lg:hidden"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
          >
            {menuOpen ? <X size={22} strokeWidth={1.25} /> : <Menu size={22} strokeWidth={1.25} />}
          </button>
        </div>
      </div>
    </header>
    {/* Rendered outside <header>: its backdrop-filter would otherwise clip this fixed overlay. */}
    <MobileMenu open={menuOpen} onClose={close} />
    </>
  );
}
