import type { Metadata } from "next";
import Link from "next/link";
import { Upload, Users } from "lucide-react";
import { ContactFormButton } from "@/components/crm/ContactForm";
import { ExportMenu } from "@/components/crm/ExportMenu";
import { FilterBar, Pagination } from "@/components/crm/FilterBar";
import { ContactStatusBadge, SourceBadge } from "@/components/crm/badges";
import { EmptyState, PageHeader, Panel, btn, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { CONTACT_STATUSES, CONTACT_STATUS_LABELS, CRM_SERVICES, LEAD_SOURCES, SERVICE_LABELS, SOURCE_LABELS, label } from "@/lib/crm/constants";
import { filtersFrom } from "@/lib/crm/params";
import { allTags, listContacts } from "@/services/crm/contactService";

export const metadata: Metadata = { title: "Contacts" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;

export default async function ContactsPage({ searchParams }: { searchParams: SP }) {
  await requireAdminPage();
  const f = filtersFrom(searchParams);
  const [{ items, total, page, pages }, tags] = await Promise.all([listContacts(f), allTags()]);
  const exportQs = new URLSearchParams(Object.entries(searchParams).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const filtered = Object.keys(searchParams).some((k) => k !== "page" && searchParams[k]);

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Contacts"
        description="Everyone you're in touch with, from every channel, in one list."
        actions={
          <>
            <Link href="/admin/crm/import" className={btn("secondary")}>
              <Upload size={16} aria-hidden="true" /> Import
            </Link>
            <ExportMenu endpoint="/api/admin/contacts/export" query={exportQs} />
            <ContactFormButton />
          </>
        }
      />
      <FilterBar
        searchPlaceholder="Search name, email, phone, company or tag"
        selects={[
          { name: "source", label: "Source", options: LEAD_SOURCES.map((s) => ({ value: s, label: SOURCE_LABELS[s] })) },
          { name: "status", label: "Status", options: CONTACT_STATUSES.map((s) => ({ value: s, label: CONTACT_STATUS_LABELS[s] })) },
          { name: "service", label: "Service", options: CRM_SERVICES.map((s) => ({ value: s, label: SERVICE_LABELS[s] })) },
          ...(tags.length ? [{ name: "tag", label: "Tag", options: tags.map((t) => ({ value: t, label: t })) }] : []),
        ]}
        sorts={[
          { value: "newest", label: "Newest" },
          { value: "recent", label: "Recent activity" },
          { value: "name", label: "Name A–Z" },
          { value: "oldest", label: "Oldest" },
        ]}
      />

      <Panel bodyClassName="">
        {items.length === 0 ? (
          <EmptyState icon={<Users size={22} aria-hidden="true" />} title={filtered ? "No contacts match" : "No contacts yet"}>
            {filtered
              ? "Try a different search or clear the filters."
              : "Contacts appear here when someone books a call on your website, or when you add, import or capture them from Gmail and WhatsApp."}
          </EmptyState>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[14px]">
                <thead className="border-b border-line text-[12px] uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium">Name</th>
                    <th scope="col" className="px-5 py-3 font-medium">Company</th>
                    <th scope="col" className="px-5 py-3 font-medium">Source</th>
                    <th scope="col" className="px-5 py-3 font-medium">Status</th>
                    <th scope="col" className="px-5 py-3 font-medium">Services</th>
                    <th scope="col" className="px-5 py-3 font-medium">Added</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((c) => (
                    <tr key={c._id.toString()} className="transition-colors hover:bg-ivory/60">
                      <td className="px-5 py-3">
                        <Link href={`/admin/crm/contacts/${c._id}`} className="font-medium text-ink underline-offset-4 hover:text-accent-dark hover:underline">
                          {c.name}
                        </Link>
                        <p className="text-[12px] text-muted">{c.email || c.phone || c.whatsapp}</p>
                      </td>
                      <td className="px-5 py-3 text-muted">{c.company || "—"}</td>
                      <td className="px-5 py-3">
                        <SourceBadge source={c.source} />
                      </td>
                      <td className="px-5 py-3">
                        <ContactStatusBadge status={c.status} />
                      </td>
                      <td className="max-w-[220px] px-5 py-3 text-[13px] text-muted">
                        {(c.services ?? []).map((s) => label(SERVICE_LABELS, s)).join(", ") || "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line">
              <Pagination page={page} pages={pages} total={total} params={searchParams} noun="contact" />
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
