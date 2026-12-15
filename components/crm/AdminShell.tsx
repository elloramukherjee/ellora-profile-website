"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChartColumn,
  ExternalLink,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  PhoneCall,
  Settings,
  SquareKanban,
  Target,
  Upload,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { LogoMark } from "@/components/navigation/LogoMark";
import { api } from "@/lib/crm/client";

type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

/** Modules appear here as each build phase ships. */
export const NAV: NavGroup[] = [
  { label: "Overview", items: [{ href: "/admin/crm", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "Sales",
    items: [
      { href: "/admin/crm/contacts", label: "Contacts", icon: Users },
      { href: "/admin/crm/leads", label: "Leads", icon: Target },
      { href: "/admin/crm/pipeline", label: "Pipeline", icon: SquareKanban },
      { href: "/admin/crm/discovery-calls", label: "Discovery calls", icon: PhoneCall },
      { href: "/admin/crm/tasks", label: "Follow-ups", icon: ListChecks },
    ],
  },
  {
    label: "Inbox",
    items: [
      { href: "/admin/crm/gmail", label: "Gmail", icon: Mail },
      { href: "/admin/crm/whatsapp", label: "WhatsApp", icon: MessageCircle },
    ],
  },
  {
    label: "Data",
    items: [
      { href: "/admin/crm/import", label: "Import", icon: Upload },
      { href: "/admin/crm/reports", label: "Reports", icon: ChartColumn },
    ],
  },
  { label: "System", items: [{ href: "/admin/crm/settings", label: "Settings", icon: Settings }] },
];

function NavList({ enabled, onNavigate }: { enabled: string[]; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="CRM" className="flex flex-col gap-6">
      {NAV.map((group) => {
        const items = group.items.filter((i) => enabled.includes(i.href));
        if (!items.length) return null;
        return (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map(({ href, label, icon: Icon }) => {
                const active = href === "/admin/crm" ? pathname === href : pathname.startsWith(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-md px-3 py-2 text-[14px] transition-colors ${
                        active ? "bg-white font-medium text-ink shadow-soft" : "text-muted hover:bg-white/70 hover:text-ink"
                      }`}
                    >
                      <Icon size={17} strokeWidth={1.75} className={active ? "text-accent-dark" : ""} aria-hidden="true" />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin/crm" className="flex items-center gap-2.5 px-3">
      <LogoMark size={28} className="text-ink" />
      <span className="font-serif text-[22px] leading-none text-ink">
        Ellora <span className="italic text-accent-dark">CRM</span>
      </span>
    </Link>
  );
}

export function AdminShell({ email, enabled, children }: { email: string; enabled: string[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function logout() {
    setLeaving(true);
    try {
      await api("/api/admin/auth/logout", { method: "POST" });
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  }

  const footer = (
    <div className="border-t border-line pt-4">
      <p className="truncate px-3 text-[12px] text-muted" title={email}>
        Signed in as <span className="text-ink">{email}</span>
      </p>
      <div className="mt-2 flex flex-col gap-0.5">
        <a href="/" target="_blank" rel="noopener" className="flex items-center gap-3 rounded-md px-3 py-2 text-[14px] text-muted hover:bg-white/70 hover:text-ink">
          <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" /> View website
        </a>
        <button
          type="button"
          onClick={logout}
          disabled={leaving}
          className="flex items-center gap-3 rounded-md px-3 py-2 text-left text-[14px] text-muted hover:bg-white/70 hover:text-ink disabled:opacity-60"
        >
          <LogOut size={16} strokeWidth={1.75} aria-hidden="true" /> {leaving ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-line bg-ivory px-3 py-6 lg:flex">
        <div className="flex flex-col gap-8 overflow-y-auto">
          <Brand />
          <NavList enabled={enabled} />
        </div>
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ivory/95 px-4 backdrop-blur lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-md text-ink hover:bg-white"
          aria-label="Open menu"
          aria-expanded={open}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="CRM menu">
          <button type="button" className="absolute inset-0 bg-ink/30" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col justify-between overflow-y-auto bg-ivory px-3 py-5 shadow-lift">
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <Brand />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-white"
                  aria-label="Close menu"
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <NavList enabled={enabled} onNavigate={() => setOpen(false)} />
            </div>
            {footer}
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</div>
      </div>
    </div>
  );
}
