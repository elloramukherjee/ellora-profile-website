"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { api } from "@/lib/crm/client";
import { Alert, CrmButton, inputClass } from "./ui";

/** Adds a timestamped note to a contact's (or lead's) timeline. */
export function NoteComposer({ endpoint }: { endpoint: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        setBusy(true);
        setError(null);
        try {
          await api(endpoint, { method: "POST", body: { text } });
          setText("");
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not save the note.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {error && <Alert tone="red">{error}</Alert>}
      <label htmlFor="note-text" className="sr-only">
        New note
      </label>
      <textarea id="note-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write an internal note…" className={inputClass} maxLength={2000} />
      <div className="flex justify-end">
        <CrmButton type="submit" size="sm" disabled={busy || !text.trim()}>
          {busy && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}
          Add note
        </CrmButton>
      </div>
    </form>
  );
}
