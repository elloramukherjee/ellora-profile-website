"use client";

import { ArrowUpRight } from "lucide-react";
import { useEnquiry, type EnquiryPrefill } from "@/components/layout/EnquiryContext";
import { Button } from "./Button";

type Props = {
  label?: string;
  prefill?: EnquiryPrefill;
  variant?: "primary" | "outline" | "ghost" | "light";
  size?: "sm" | "md" | "lg";
  className?: string;
  icon?: boolean;
};

/** Opens the discovery-call modal, optionally with a service preselected. */
export function BookCallButton({
  label = "Book a Free Discovery Call",
  prefill,
  variant = "primary",
  size = "md",
  className = "",
  icon = true,
}: Props) {
  const { openEnquiry } = useEnquiry();
  return (
    <Button variant={variant} size={size} className={className} onClick={() => openEnquiry(prefill)} aria-haspopup="dialog">
      {label}
      {icon && (
        <ArrowUpRight
          size={16}
          strokeWidth={1.5}
          className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden
        />
      )}
    </Button>
  );
}
