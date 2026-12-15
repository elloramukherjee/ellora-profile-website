"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/crm/client";
import { CrmButton } from "./ui";

/** Finishes an import that was interrupted (for example, the tab was closed). */
export function ResumeImportButton({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <CrmButton
        size="sm"
        variant="secondary"
        disabled={state.startsWith("Importing")}
        onClick={async () => {
          try {
            let p = await api<{ processed: number; total: number; done: boolean }>(`/api/admin/import/${id}/run`, { method: "POST", body: {} });
            while (!p.done) {
              setState(`Importing ${p.processed} of ${p.total}…`);
              p = await api(`/api/admin/import/${id}/run`, { method: "POST", body: {} });
            }
            setState("");
            router.refresh();
          } catch (e) {
            setState(e instanceof ApiError ? e.message : "Could not continue.");
          }
        }}
      >
        Finish import
      </CrmButton>
      {state && <span className="text-[12px] text-muted" aria-live="polite">{state}</span>}
    </span>
  );
}
