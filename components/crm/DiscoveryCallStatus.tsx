"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/crm/client";

const STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"] as const;

/** Changes a discovery call's status; saved to MongoDB straight away. */
export function DiscoveryCallStatus({ id, status, label }: { id: string; status: string; label: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function change(next: string) {
    const prev = value;
    setValue(next);
    setState("saving");
    try {
      await api(`/api/admin/discovery-calls/${id}`, { method: "PATCH", body: { status: next } });
      setState("saved");
      router.refresh();
    } catch {
      setValue(prev);
      setState("error");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={label}
        value={value}
        disabled={state === "saving"}
        onChange={(e) => change(e.target.value)}
        className="h-9 rounded-md border border-line bg-white px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <span aria-live="polite" className={`text-[12px] ${state === "error" ? "text-red-800" : "text-muted"}`}>
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Not saved, try again" : ""}
      </span>
    </div>
  );
}
