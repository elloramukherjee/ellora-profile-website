"use client";

import { usePathname } from "next/navigation";

/**
 * Wraps the public site's header, footer and floating buttons so they are not shown
 * inside the private /admin area, which has its own layout.
 */
export function SiteChrome({
  header,
  footer,
  children,
}: {
  header: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdmin) return <main id="main">{children}</main>;

  return (
    <>
      {header}
      <main id="main">{children}</main>
      {footer}
    </>
  );
}
