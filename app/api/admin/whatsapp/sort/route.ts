import { adminRoute } from "@/lib/crm/auth/guard";
import { ok } from "@/lib/crm/http";
import { classifyPending, countUnsorted } from "@/services/crm/messageService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Has Gemini sort a few new WhatsApp messages from unknown numbers. The browser repeats it while `more` is true. */
export const POST = adminRoute(async () => {
  const r = await classifyPending("whatsapp", 5);
  const unsorted = await countUnsorted("whatsapp");
  return ok({ classified: r.classified, unsorted, note: r.note, more: unsorted > 0 && !r.note && r.classified > 0 });
});
