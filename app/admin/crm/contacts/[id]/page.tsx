import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Types } from "mongoose";
import { ArrowLeft, Building2, Globe, Mail, MapPin, MessageCircle, Phone, Tag } from "lucide-react";
import { ContactFormButton } from "@/components/crm/ContactForm";
import { DeleteButton } from "@/components/crm/DeleteButton";
import { LeadFormButton } from "@/components/crm/LeadForm";
import { NoteComposer } from "@/components/crm/NoteComposer";
import { TaskFormButton, TaskItem } from "@/components/crm/Tasks";
import { Timeline } from "@/components/crm/Timeline";
import { ContactStatusBadge, LeadStatusBadge, PriorityBadge, SourceBadge, formatINR } from "@/components/crm/badges";
import { Badge, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { SERVICE_LABELS, label } from "@/lib/crm/constants";
import { plain } from "@/lib/crm/plain";
import { connectToDatabase } from "@/lib/mongodb";
import { Activity } from "@/models/crm/Activity";
import { Contact } from "@/models/crm/Contact";
import { Lead } from "@/models/crm/Lead";
import { Task } from "@/models/crm/Task";
import { getCrmSettings } from "@/services/crm/contactService";
import { leadCode } from "@/services/crm/leadService";
import { istDayRange } from "@/services/crm/taskService";
import { ConversationHistory } from "@/components/crm/ConversationHistory";

export const metadata: Metadata = { title: "Contact" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "timeline", label: "Activity timeline" },
  { id: "email", label: "Emails" },
  { id: "whatsapp", label: "WhatsApp" },
] as const;

function Detail({ icon, label: l, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-2.5">
      <span className="mt-0.5 text-muted" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[12px] text-muted">{l}</p>
        <div className="break-words text-[14px] text-ink">{children}</div>
      </div>
    </div>
  );
}

export default async function ContactPage({ params, searchParams }: { params: { id: string }; searchParams: { tab?: string } }) {
  await requireAdminPage();
  if (!Types.ObjectId.isValid(params.id)) notFound();
  await connectToDatabase();
  const contact = await Contact.findById(params.id).lean();
  if (!contact) notFound();

  const tab = TABS.some((t) => t.id === searchParams.tab) ? searchParams.tab! : "overview";
  const [leads, tasks, activities, notes, settings] = await Promise.all([
    Lead.find({ contactId: contact._id }).sort({ createdAt: -1 }).lean(),
    Task.find({ contactId: contact._id }).sort({ status: -1, dueAt: 1 }).limit(100).lean(),
    tab === "timeline" ? Activity.find({ contactId: contact._id }).sort({ createdAt: -1 }).limit(300).lean() : Promise.resolve([]),
    Activity.find({ contactId: contact._id, type: "note.added" }).sort({ createdAt: -1 }).limit(50).lean(),
    getCrmSettings(),
  ]);
  const { start } = istDayRange();
  const wa = contact.whatsappNormalized || contact.phoneNormalized;

  return (
    <>
      <Link href="/admin/crm/contacts" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden="true" /> Contacts
      </Link>

      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ContactStatusBadge status={contact.status} />
            <SourceBadge source={contact.source} />
          </div>
          <h1 className="mt-3 text-[36px] leading-tight sm:text-[42px]">{contact.name}</h1>
          {contact.company && <p className="mt-1 text-[15px] text-muted">{contact.company}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <LeadFormButton contact={{ _id: contact._id.toString(), name: contact.name, company: contact.company, email: contact.email }} label="New lead" size="sm" variant="secondary" />
          <TaskFormButton contactId={contact._id.toString()} defaultReminder={settings.defaultReminderMinutes} variant="secondary" />
          <ContactFormButton contact={plain(contact)} />
          <DeleteButton
            endpoint={`/api/admin/contacts/${contact._id}`}
            redirectTo="/admin/crm/contacts"
            title={`Delete ${contact.name}?`}
            message={
              <>
                This permanently deletes the contact, their {leads.length} lead{leads.length === 1 ? "" : "s"}, follow-ups and timeline. Emails and
                WhatsApp messages stay in the inbox but are no longer linked. This cannot be undone.
              </>
            }
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="flex flex-col gap-6">
          <Panel title="Contact details" bodyClassName="px-5 py-2">
            {contact.email && (
              <Detail icon={<Mail size={16} />} label="Email">
                <a href={`mailto:${contact.email}`} className="hover:text-accent-dark hover:underline">
                  {contact.email}
                </a>
              </Detail>
            )}
            {contact.phone && (
              <Detail icon={<Phone size={16} />} label="Phone">
                <a href={`tel:${contact.phoneNormalized || contact.phone}`} className="hover:text-accent-dark hover:underline">
                  {contact.phone}
                </a>
              </Detail>
            )}
            {wa && (
              <Detail icon={<MessageCircle size={16} />} label="WhatsApp">
                <a href={`https://wa.me/${wa.replace("+", "")}`} target="_blank" rel="noopener noreferrer" className="hover:text-accent-dark hover:underline">
                  {contact.whatsapp || contact.phone}
                </a>
              </Detail>
            )}
            {(contact.company || contact.industry) && (
              <Detail icon={<Building2 size={16} />} label="Company">
                {[contact.company, contact.industry].filter(Boolean).join(" · ")}
              </Detail>
            )}
            {contact.website && (
              <Detail icon={<Globe size={16} />} label="Website">
                <a href={/^https?:/.test(contact.website) ? contact.website : `https://${contact.website}`} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-accent-dark hover:underline">
                  {contact.website}
                </a>
              </Detail>
            )}
            {contact.location && (
              <Detail icon={<MapPin size={16} />} label="Location">
                {contact.location}
              </Detail>
            )}
            <Detail icon={<Tag size={16} />} label="Interested services">
              {(contact.services ?? []).length ? (contact.services ?? []).map((s) => label(SERVICE_LABELS, s)).join(", ") : "—"}
            </Detail>
            {(contact.tags ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 py-2.5">
                {(contact.tags ?? []).map((t) => (
                  <Link key={t} href={`/admin/crm/contacts?tag=${encodeURIComponent(t)}`}>
                    <Badge>#{t}</Badge>
                  </Link>
                ))}
              </div>
            )}
            <p className="border-t border-line py-3 text-[12px] text-muted">
              Added {formatDate(contact.createdAt, true)} · Updated {formatDate(contact.updatedAt, true)}
            </p>
          </Panel>
          {contact.notes && (
            <Panel title="Summary notes">
              <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink">{contact.notes}</p>
            </Panel>
          )}
        </div>

        <div className="min-w-0">
          <nav aria-label="Contact sections" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map((t) => (
              <Link
                key={t.id}
                href={t.id === "overview" ? `?` : `?tab=${t.id}`}
                aria-current={tab === t.id ? "page" : undefined}
                className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[14px] ${
                  tab === t.id ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </nav>

          {tab === "overview" && (
            <div className="flex flex-col gap-6">
              <Panel title={`Leads (${leads.length})`} bodyClassName="">
                {leads.length === 0 ? (
                  <p className="px-5 py-6 text-[14px] text-muted">No leads yet. Use &ldquo;New lead&rdquo; to start one.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {leads.map((l) => (
                      <li key={l._id.toString()} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <Link href={`/admin/crm/leads/${l._id}`} className="font-medium text-ink underline-offset-4 hover:text-accent-dark hover:underline">
                            {leadCode(l.number)} · {l.title}
                          </Link>
                          <p className="text-[12px] text-muted">
                            {label(SERVICE_LABELS, l.service)} · {formatINR(l.value)} · Created {formatDate(l.createdAt)}
                            {l.nextFollowUp ? ` · Follow up ${formatDate(l.nextFollowUp)}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <PriorityBadge priority={l.priority} />
                          <LeadStatusBadge status={l.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Follow-ups" bodyClassName="">
                {tasks.length === 0 ? (
                  <p className="px-5 py-6 text-[14px] text-muted">No follow-ups scheduled.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {plain(tasks).map((t: Parameters<typeof TaskItem>[0]["task"]) => (
                      <TaskItem key={t._id} task={t} showContact={false} overdue={t.status === "open" && new Date(t.dueAt) < start} />
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Internal notes">
                <NoteComposer endpoint={`/api/admin/contacts/${contact._id}/notes`} />
                {notes.length > 0 && (
                  <div className="mt-5">
                    <Timeline items={plain(notes)} />
                  </div>
                )}
              </Panel>
            </div>
          )}

          {tab === "timeline" && (
            <Panel title="Everything that happened with this contact">
              <Timeline items={plain(activities)} />
            </Panel>
          )}

          {(tab === "email" || tab === "whatsapp") && (
            <ConversationHistory contactId={contact._id.toString()} channel={tab === "email" ? "gmail" : "whatsapp"} />
          )}
        </div>
      </div>
    </>
  );
}
