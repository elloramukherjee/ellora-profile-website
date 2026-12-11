import type { Metadata } from "next";
import { LegalPage } from "@/components/sections/LegalPage";

export const metadata: Metadata = { title: "Terms", alternates: { canonical: "/terms" } };

// ✏️ Template only — review before launch.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="December 2026">
      <p>By using this website you agree to these terms. This template should be reviewed before publication.</p>
      <h2>Discovery call requests</h2>
      <p>
        Submitting the booking form sends a <strong>request</strong> for a call. It is not a confirmed appointment until
        you receive a confirmation by email.
      </p>
      <h2>Project information</h2>
      <p>
        Portfolio items are labelled as live, demo or in development. Sample descriptions are provided for illustration
        and do not represent client results.
      </p>
      <h2>Services</h2>
      <p>Any engagement is governed by a separate written proposal or agreement covering scope, timelines and fees.</p>
      <h2>Content</h2>
      <p>All content on this website is owned by Ellora unless stated otherwise and may not be reproduced without permission.</p>
    </LegalPage>
  );
}
