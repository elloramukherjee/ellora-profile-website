import { ChevronDown, Download } from "lucide-react";
import { btn } from "./ui";

/** "Export" button with a small menu: Excel (.xlsx) or CSV. Works without JavaScript. */
export function ExportMenu({ endpoint, query }: { endpoint: string; query: string }) {
  const href = (format?: string) => {
    const sp = new URLSearchParams(query);
    if (format) sp.set("format", format);
    const qs = sp.toString();
    return `${endpoint}${qs ? `?${qs}` : ""}`;
  };
  return (
    <details className="group relative">
      <summary className={`${btn("secondary")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <Download size={16} aria-hidden="true" /> Export
        <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-md border border-line bg-white py-1 shadow-lift">
        <a href={href("xlsx")} className="block px-4 py-2 text-[14px] text-ink hover:bg-ivory">
          Excel (.xlsx)
        </a>
        <a href={href()} className="block px-4 py-2 text-[14px] text-ink hover:bg-ivory">
          CSV
        </a>
      </div>
    </details>
  );
}
