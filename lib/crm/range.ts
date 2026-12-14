/** Date-range presets for reports, in India time. */
export const RANGE_PRESETS = [
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "ytd", label: "This year" },
  { value: "12m", label: "Last 12 months" },
  { value: "all", label: "All time" },
] as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function resolveRange(sp: { range?: string; from?: string; to?: string }) {
  const now = new Date();
  if (sp.from && DAY.test(sp.from) && sp.to && DAY.test(sp.to)) {
    return { key: "custom", from: new Date(`${sp.from}T00:00:00+05:30`), to: new Date(`${sp.to}T23:59:59.999+05:30`), fromStr: sp.from, toStr: sp.to };
  }
  const key = RANGE_PRESETS.some((p) => p.value === sp.range) ? sp.range! : "12m";
  let from: Date | undefined;
  if (key === "30d") from = new Date(now.getTime() - 30 * 864e5);
  if (key === "90d") from = new Date(now.getTime() - 90 * 864e5);
  if (key === "ytd") from = new Date(`${now.getFullYear()}-01-01T00:00:00+05:30`);
  if (key === "12m") {
    from = new Date(now);
    from.setMonth(from.getMonth() - 11, 1);
    from.setHours(0, 0, 0, 0);
  }
  return { key, from, to: key === "all" ? undefined : now, fromStr: "", toStr: "" };
}
