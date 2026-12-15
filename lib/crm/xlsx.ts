import "server-only";
import * as XLSX from "xlsx";

/**
 * Excel (.xlsx) export. Text is written as text cells, so spreadsheet apps never run it as a
 * formula; dates are real dates and numbers real numbers.
 */
export function toXlsx(sheets: { name: string; columns: { key: string; label: string }[]; rows: Record<string, unknown>[] }[]): Buffer {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const aoa = [
      s.columns.map((c) => c.label),
      ...s.rows.map((r) =>
        s.columns.map((c) => {
          const v = r[c.key];
          if (v === null || v === undefined) return "";
          if (Array.isArray(v)) return v.join("; ");
          if (v instanceof Date || typeof v === "number" || typeof v === "boolean") return v;
          return String(v);
        }),
      ),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true, dateNF: "yyyy-mm-dd hh:mm" });
    ws["!cols"] = s.columns.map((c, i) => ({ wch: Math.min(48, Math.max(c.label.length + 2, ...aoa.slice(1, 200).map((r) => String(r[i] ?? "").length + 1))) }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}

export function xlsxResponse(filename: string, buf: Buffer) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
