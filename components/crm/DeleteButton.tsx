"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/crm/client";
import { ConfirmButton } from "./Modal";

/** Deletes a record after confirmation, then goes to `redirectTo` (or refreshes). */
export function DeleteButton({ endpoint, redirectTo, title, message, label = "Delete" }: { endpoint: string; redirectTo?: string; title: string; message: React.ReactNode; label?: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label={label}
      icon={<Trash2 size={14} aria-hidden="true" />}
      title={title}
      message={message}
      confirmLabel="Delete permanently"
      onConfirm={async () => {
        await api(endpoint, { method: "DELETE" });
        if (redirectTo) router.push(redirectTo);
        router.refresh();
      }}
    />
  );
}
