"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { LoaderCircle, Search, X } from "lucide-react";
import { inputClass } from "./ui";

export type FilterSelect = { name: string; label: string; options: { value: string; label: string }[] };

/** Search box + dropdown filters + date range, all kept in the URL so views can be bookmarked. */
export function FilterBar({
  searchPlaceholder,
  selects,
  dates = true,
  sorts,
}: {
  searchPlaceholder: string;
  selects: FilterSelect[];
  dates?: boolean;
  sorts?: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  function update(next: Record<string, string>) {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) v ? sp.set(k, v) : sp.delete(k);
    sp.delete("page");
    start(() => router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  }

  useEffect(() => {
    if ((params.get("q") ?? "") === q) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => update({ q }), 300);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = [...params.keys()].some((k) => k !== "page" && k !== "view");
  const selectCls = `${inputClass} w-auto min-w-[140px] pr-8`;

  return (
    <div className="mb-5 flex flex-col gap-3 rounded-lg border border-line bg-ivory/60 p-3 lg:flex-row lg:flex-wrap lg:items-center" role="search">
      <div className="relative min-w-[220px] flex-1">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <label htmlFor="filter-q" className="sr-only">
          Search
        </label>
        <input
          id="filter-q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={searchPlaceholder}
          className={`${inputClass} pl-9`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {selects.map((s) => (
          <div key={s.name}>
            <label htmlFor={`filter-${s.name}`} className="sr-only">
              {s.label}
            </label>
            <select
              id={`filter-${s.name}`}
              value={params.get(s.name) ?? ""}
              onChange={(e) => update({ [s.name]: e.target.value })}
              className={selectCls}
            >
              <option value="">{s.label}: all</option>
              {s.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        ))}
        {dates && (
          <>
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              From
              <input type="date" value={params.get("from") ?? ""} onChange={(e) => update({ from: e.target.value })} className={`${inputClass} w-auto`} />
            </label>
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              To
              <input type="date" value={params.get("to") ?? ""} onChange={(e) => update({ to: e.target.value })} className={`${inputClass} w-auto`} />
            </label>
          </>
        )}
        {sorts && (
          <div>
            <label htmlFor="filter-sort" className="sr-only">
              Sort
            </label>
            <select id="filter-sort" value={params.get("sort") ?? sorts[0].value} onChange={(e) => update({ sort: e.target.value })} className={selectCls}>
              {sorts.map((o) => (
                <option key={o.value} value={o.value}>
                  Sort: {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {active && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              const view = params.get("view");
              start(() => router.replace(view ? `${pathname}?view=${view}` : pathname, { scroll: false }));
            }}
            className="flex h-10 items-center gap-1 rounded-md px-2 text-[13px] text-muted hover:text-ink"
          >
            <X size={14} aria-hidden="true" /> Clear
          </button>
        )}
        {pending && <LoaderCircle size={16} className="animate-spin text-muted" aria-label="Loading" />}
      </div>
    </div>
  );
}

export function Pagination({ page, pages, total, params, noun }: { page: number; pages: number; total: number; params: Record<string, string | undefined>; noun: string }) {
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    if (p > 1) sp.set("page", String(p));
    else sp.delete("page");
    return `?${sp}`;
  };
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3 text-[13px] text-muted">
      <span>
        {total} {noun}
        {total === 1 ? "" : "s"}
      </span>
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-2">
          {page > 1 ? (
            <a className="rounded-md border border-line px-3 py-1.5 text-ink hover:bg-ivory" href={href(page - 1)}>
              Previous
            </a>
          ) : null}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <a className="rounded-md border border-line px-3 py-1.5 text-ink hover:bg-ivory" href={href(page + 1)}>
              Next
            </a>
          ) : null}
        </nav>
      )}
    </div>
  );
}
