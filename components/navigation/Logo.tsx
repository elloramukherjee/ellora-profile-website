import Link from "next/link";
import { LogoMark } from "./LogoMark";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`group inline-flex items-center gap-3 text-ink ${className}`}
      aria-label="Ellora — home"
    >
      <LogoMark size={38} className="transition-transform duration-500 group-hover:-translate-y-0.5" />
      <span className="font-serif text-[1.5rem] font-medium leading-none tracking-[0.3em]">ELLORA</span>
    </Link>
  );
}
