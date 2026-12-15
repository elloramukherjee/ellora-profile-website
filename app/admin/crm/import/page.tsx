import type { Metadata } from "next";
import { History } from "lucide-react";
import { ImportWizard } from "@/components/crm/ImportWizard";
import { ResumeImportButton } from "@/components/crm/ResumeImportButton";
import { EmptyState, PageHeader, Panel, formatDate } from "@/components/crm/ui";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { listImports } from "@/services/crm/importService";

export const metadata: Metadata = { title: "Import" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, [string, string]> = {
  uploaded: ["Not started", "text-muted"],
  importing: ["Unfinished", "text-amber-800"],
  completed: ["Completed", "text-emerald-800"],
  cancelled: ["Cancelled", "text-muted"],
  expired: ["Expired", "text-muted"],
};

export default async function ImportPage() {
  await requireAdminPage();
  const jobs = await listImports();
  const nf = new Intl.NumberFormat("en-IN");

  return (
    <>
      <PageHeader
        eyebrow="Data"
        title="Import"
        description="Bring contacts and leads in from Excel or CSV. You match the columns and review every row before anything is saved to MongoDB."
      />
      <ImportWizard />

      <Panel
        className="mt-8"
        title={
          <span className="flex items-center gap-2">
            <History size={16} className="text-accent-dark" aria-hidden="true" /> Import history
          </span>
        }
        bodyClassName=""
      >
        {jobs.length === 0 ? (
          <EmptyState icon={<History size={22} aria-hidden="true" />} title="No imports yet">
            Each import is listed here with what it added, and a report of any rows that were skipped.
          </EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[14px]">
              <thead className="border-b border-line text-[12px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">File</th>
                  <th scope="col" className="px-5 py-3 font-medium">Date</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Rows</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">New</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Updated</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Leads</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Skipped / problems</th>
                  <th scope="col" className="px-5 py-3 font-medium">Status</th>
                  <th scope="col" className="px-5 py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {jobs.map((j) => {
                  const s: Partial<Record<string, number>> = j.summary ?? {};
                  const problems = (s.skipped ?? 0) + (s.failed ?? 0);
                  const [label, tone] = STATUS[j.status] ?? [j.status, "text-muted"];
                  const id = String(j._id);
                  return (
                    <tr key={id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">{j.fileName}</p>
                        <p className="text-[12px] text-muted">{j.fileType.toUpperCase()}{j.sheetName && j.fileType !== "csv" ? ` · ${j.sheetName}` : ""}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate((j as { createdAt?: Date }).createdAt, true)}</td>
                      <td className="px-5 py-3 text-right">{nf.format(j.rowCount)}</td>
                      <td className="px-5 py-3 text-right">{nf.format(s.created ?? 0)}</td>
                      <td className="px-5 py-3 text-right">{nf.format(s.updated ?? 0)}</td>
                      <td className="px-5 py-3 text-right">{nf.format(s.leads ?? 0)}</td>
                      <td className="px-5 py-3 text-right">{nf.format(problems)}</td>
                      <td className={`px-5 py-3 ${tone}`}>{label}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        {j.status === "importing" ? (
                          <ResumeImportButton id={id} />
                        ) : problems > 0 || (j.problems?.length ?? 0) > 0 ? (
                          <span className="text-[13px]">
                            Report:{" "}
                            <a className="text-accent-dark underline underline-offset-4" href={`/api/admin/import/${id}/problems?format=xlsx`}>Excel</a>{" "}
                            <a className="text-accent-dark underline underline-offset-4" href={`/api/admin/import/${id}/problems`}>CSV</a>
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
