"use client";

import { createContext, useCallback, useContext, useState } from "react";
import type { ServiceSlug } from "@/types";

export interface EnquiryPrefill {
  service?: ServiceSlug;
  projectDescription?: string;
}

interface EnquiryContextValue {
  open: boolean;
  prefill: EnquiryPrefill;
  openEnquiry: (prefill?: EnquiryPrefill) => void;
  closeEnquiry: () => void;
}

const EnquiryContext = createContext<EnquiryContextValue | null>(null);

export function EnquiryProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [prefill, setPrefill] = useState<EnquiryPrefill>({});

  const openEnquiry = useCallback((p: EnquiryPrefill = {}) => {
    setPrefill(p);
    setOpen(true);
  }, []);
  const closeEnquiry = useCallback(() => setOpen(false), []);

  return (
    <EnquiryContext.Provider value={{ open, prefill, openEnquiry, closeEnquiry }}>
      {children}
    </EnquiryContext.Provider>
  );
}

export function useEnquiry() {
  const ctx = useContext(EnquiryContext);
  if (!ctx) throw new Error("useEnquiry must be used inside EnquiryProvider");
  return ctx;
}
