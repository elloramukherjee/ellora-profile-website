import "server-only";
import { connectToDatabase } from "@/lib/mongodb";
import { AuditLog } from "@/models/crm/AuditLog";

export interface AuditEntry {
  action: string;
  actor?: string;
  outcome?: "success" | "failure";
  target?: string;
  detail?: string;
  ipHash?: string;
}

/** Best-effort audit record: never throws, never blocks the main action on failure. */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await connectToDatabase();
    await AuditLog.create({
      ...entry,
      target: entry.target?.slice(0, 200),
      detail: entry.detail?.slice(0, 500),
    });
  } catch (err) {
    console.error("[crm] audit log write failed:", err instanceof Error ? err.message : err);
  }
}
