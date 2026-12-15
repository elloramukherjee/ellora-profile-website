import type { Metadata } from "next";
import { LegalPage } from "@/components/sections/LegalPage";
import { siteConfig } from "@/data/site";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

// ✏️ Template only — review and adapt to your jurisdiction (e.g. India's DPDP Act, GDPR) before launch.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <p>
        This policy explains how personal information submitted through this website is collected and used.
      </p>
      <h2>Information collected</h2>
      <p>When you request a discovery call, the following details are collected:</p>
      <ul>
        <li>Name, email address, and optionally company name and phone / WhatsApp number</li>
        <li>The service you are interested in, preferred date and time, and optional budget range</li>
        <li>Your project description</li>
      </ul>
      <h2>How it is used</h2>
      <p>
        Your information is used only to respond to your enquiry, arrange a call and discuss your project. It is never
        sold or shared with third parties for marketing.
      </p>
      <h2>Storage and email</h2>
      <p>
        Booking requests are stored securely in a MongoDB Atlas database. Confirmation emails are sent using the Gmail
        API.
      </p>
      <h2>Emails and WhatsApp messages</h2>
      <p>
        If you email me or message my WhatsApp Business number, your message, name, email address or phone number are
        stored in my private customer records (also in MongoDB Atlas) so I can reply and keep track of our conversation.
        WhatsApp messages are received and sent through Meta&rsquo;s official WhatsApp Business Cloud API. I use Google
        Gemini to help sort incoming messages and draft replies; every reply is read and approved by me before it is
        sent, and nothing is sent automatically.
      </p>
      <h2>Your rights</h2>
      <p>
        You can ask for your information to be corrected or deleted at any time by emailing{" "}
        <a className="underline underline-offset-4" href={`mailto:${siteConfig.contact.email}`}>
          {siteConfig.contact.email}
        </a>
        .
      </p>
    </LegalPage>
  );
}
