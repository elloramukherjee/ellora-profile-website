"use client";

import { useId, useState } from "react";

/**
 * Small hand-built charts for the CRM (no chart library).
 * Colours were checked with the data-viz palette validator:
 *  - single-series bars use one bronze (#A47A35): passes lightness, chroma and 3:1 contrast on white
 *  - Won / Lost use blue / orange (CVD-safe pair); orange is under 3:1, so both always carry visible labels
 * Every chart has hover/focus tooltips and a "Show as table" view, so nothing relies on colour alone.
 */
export const BAR = "#A47A35";
export const WON = "#257de0";
export const LOST = "#f47230";

const nf = new Intl.NumberFormat("en-IN");
const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

function TableToggle({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mt-3">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="text-[12px] text-muted underline-offset-4 hover:text-ink hover:underline">
        {open ? "Hide table" : "Show as table"}
      </button>
      {open && (
        <table id={id} className="mt-2 w-full text-left text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="text-muted">
            <tr>
              {head.map((h, i) => (
                <th key={h} scope="col" className={`border-b border-line py-1.5 font-medium ${i ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r[0])}>
                {r.map((c, i) => (
                  <td key={i} className={`border-b border-line py-1.5 ${i ? "text-right tabular-nums" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function KpiTile({ label, value, note, tone = "default", href }: { label: string; value: number | string; note?: string; tone?: "default" | "alert"; href?: string }) {
  const body = (
    <>
      <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className={`mt-2 font-sans text-[34px] font-light leading-none tracking-tight tabular-nums ${tone === "alert" ? "text-red-800" : "text-ink"}`}>{typeof value === "number" ? nf.format(value) : value}</p>
      {note && <p className="mt-2 text-[12px] text-muted">{note}</p>}
    </>
  );
  const cls = "block rounded-lg border border-line bg-white p-5 transition-colors";
  return href ? (
    <a href={href} className={`${cls} hover:border-accent-light hover:bg-ivory/50`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Horizontal bars with the label above and the value at the end: direct labels, one hue. */
export function BarList({
  items,
  caption,
  showValue = false,
  empty = "No data yet.",
}: {
  items: { key: string; label: string; count: number; value?: number }[];
  caption: string;
  showValue?: boolean;
  empty?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...items.map((i) => i.count));
  const total = items.reduce((s, i) => s + i.count, 0);
  if (!total) return <p className="py-6 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <figure>
      <figcaption className="sr-only">{caption}</figcaption>
      <ul className="flex flex-col gap-3">
        {items.map((i) => {
          const pct = total ? Math.round((i.count / total) * 100) : 0;
          const tip = `${i.label}: ${nf.format(i.count)} lead${i.count === 1 ? "" : "s"} (${pct}%)${showValue && i.value ? ` · ${inr(i.value)} estimated` : ""}`;
          return (
            <li
              key={i.key}
              className="relative"
              tabIndex={0}
              aria-label={tip}
              onMouseEnter={() => setHover(i.key)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i.key)}
              onBlur={() => setHover(null)}
            >
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-ink">{i.label}</span>
                <span className="tabular-nums text-muted">
                  <span className="font-medium text-ink">{nf.format(i.count)}</span>
                  {showValue && i.value ? ` · ${inr(i.value)}` : ""}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3F0EA]" aria-hidden="true">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{ width: i.count ? `max(${(i.count / max) * 100}%, 6px)` : 0, background: BAR, opacity: hover && hover !== i.key ? 0.45 : 1 }}
                />
              </div>
              {hover === i.key && (
                <div role="tooltip" className="pointer-events-none absolute -top-9 right-0 z-10 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-[12px] text-white shadow-lift">
                  {tip}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <TableToggle caption={caption} head={showValue ? ["Group", "Leads", "Estimated value"] : ["Group", "Leads"]} rows={items.map((i) => (showValue ? [i.label, i.count, inr(i.value ?? 0)] : [i.label, i.count]))} />
    </figure>
  );
}

/** Monthly columns: one series, a recessive grid, a label on the latest month only. */
export function ColumnChart({ data, caption }: { data: { key: string; label: string; count: number }[]; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 220, padL = 28, padB = 26, padT = 18;
  const max = Math.max(4, ...data.map((d) => d.count));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const plotW = W - padL, plotH = H - padB - padT;
  const slot = plotW / data.length;
  const bw = Math.min(28, slot * 0.56);
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  const total = data.reduce((s, d) => s + d.count, 0);

  return (
    <figure className="relative">
      <figcaption className="sr-only">{caption}</figcaption>
      {total === 0 ? (
        <p className="py-10 text-center text-[13px] text-muted">No leads in this period yet.</p>
      ) : (
        <div className="-mx-1 overflow-x-auto px-1"><svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[540px]" role="img" aria-label={`${caption}. ${data.map((d) => `${d.label}: ${d.count}`).join(", ")}`}>
          {[0, 1, 2, 3, 4].map((t) => (
            <g key={t}>
              <line x1={padL} x2={W} y1={y(t * step)} y2={y(t * step)} stroke={t === 0 ? "#D9D4CB" : "#EFECE6"} strokeWidth={1} />
              <text x={padL - 8} y={y(t * step) + 4} textAnchor="end" fontSize="11" fill="#6E6E6E">
                {t * step}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = padL + i * slot + (slot - bw) / 2;
            const h = Math.max(0, y(0) - y(d.count));
            const r = Math.min(4, h / 2, bw / 2);
            const isLast = i === data.length - 1;
            return (
              <g key={d.key}>
                {h > 0 && (
                  <path
                    d={`M${x},${y(0)} V${y(d.count) + r} Q${x},${y(d.count)} ${x + r},${y(d.count)} H${x + bw - r} Q${x + bw},${y(d.count)} ${x + bw},${y(d.count) + r} V${y(0)} Z`}
                    fill={BAR}
                    opacity={hover !== null && hover !== i ? 0.45 : 1}
                  />
                )}
                {(isLast || hover === i) && d.count > 0 && (
                  <text x={x + bw / 2} y={y(d.count) - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#222">
                    {d.count}
                  </text>
                )}
                <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#6E6E6E">
                  {d.label}
                </text>
                {/* Larger invisible hit target */}
                <rect
                  x={padL + i * slot}
                  y={padT}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${d.label}: ${d.count} leads`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  style={{ outline: "none" }}
                />
              </g>
            );
          })}
        </svg></div>
      )}
      {hover !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-[12px] text-white shadow-lift"
          style={{ left: `${((padL + hover * slot + slot / 2) / W) * 100}%` }}
        >
          {data[hover].label}: {data[hover].count} lead{data[hover].count === 1 ? "" : "s"}
        </div>
      )}
      <TableToggle caption={caption} head={["Month", "Leads"]} rows={data.map((d) => [d.label, d.count])} />
    </figure>
  );
}

/** Won vs lost as one bar split in two, with direct labels (identity never by colour alone). */
export function WonLostBar({ won, lost, wonValue, lostValue }: { won: number; lost: number; wonValue?: number; lostValue?: number }) {
  const total = won + lost;
  if (!total) return <p className="py-6 text-center text-[13px] text-muted">No leads have been won or lost yet.</p>;
  const wp = (won / total) * 100;
  return (
    <figure>
      <figcaption className="sr-only">Won versus lost leads</figcaption>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label={`Won ${won}, lost ${lost}`}>
        {won > 0 && <div style={{ width: `${wp}%`, background: WON }} className="rounded-l" title={`Won: ${won}`} />}
        {lost > 0 && <div style={{ width: `${100 - wp}%`, background: LOST }} className="rounded-r" title={`Lost: ${lost}`} />}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-3 text-[13px]">
        <p className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: WON }} aria-hidden="true" />
          <span className="text-ink">
            Won <span className="font-medium tabular-nums">{won}</span>
            <span className="text-muted"> ({Math.round(wp)}%){wonValue ? ` · ${inr(wonValue)}` : ""}</span>
          </span>
        </p>
        <p className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: LOST }} aria-hidden="true" />
          <span className="text-ink">
            Lost <span className="font-medium tabular-nums">{lost}</span>
            <span className="text-muted"> ({Math.round(100 - wp)}%){lostValue ? ` · ${inr(lostValue)}` : ""}</span>
          </span>
        </p>
      </div>
    </figure>
  );
}
