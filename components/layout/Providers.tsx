"use client";

import { MotionConfig } from "framer-motion";
import { EnquiryProvider } from "./EnquiryContext";
import { EnquiryModal } from "@/components/forms/EnquiryModal";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <EnquiryProvider>
        {children}
        <EnquiryModal />
      </EnquiryProvider>
    </MotionConfig>
  );
}
