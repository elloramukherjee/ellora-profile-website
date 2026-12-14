import { AdminShell } from "@/components/crm/AdminShell";
import { requireAdminPage } from "@/lib/crm/auth/guard";
import { ENABLED_MODULES } from "@/lib/crm/modules";

export const dynamic = "force-dynamic";

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  return (
    <AdminShell email={session.email} enabled={ENABLED_MODULES}>
      {children}
    </AdminShell>
  );
}
