import "server-only";
import * as XLSX from "xlsx";
import { HttpError } from "@/lib/crm/http";
import { IMPORT_LIMITS } from "./fields";

export interface ParsedSheet {
  fileType: "xlsx" | "xls" | "csv";
  sheetNames: string[];
  sheetName: string;
  headers: string[];
  rows: string[][];
  /** The spreadsheet row number of each data row (for error messages). */
  rowNumbers: number[];
}

/** Works out the real file type from its first bytes (never trusts the name alone). */
function sniff(buf: Buffer, name: string): ParsedSheet["fileType"] {
  const ext = name.toLowerCase().split(".").pop();
  const zip = buf[0] === 0x50 && buf[1] === 0x4b; // "PK": .xlsx is a zip
  const ole = buf.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])); // old .xls
  if (ext === "xlsx" && zip) return "xlsx";
  if (ext === "xls" && ole) return "xls";
  if (ext === "csv" && !zip && !ole && !buf.subarray(0, 4096).includes(0)) return "csv";
  throw new HttpError(415, "Please upload an Excel file (.xlsx or .xls) or a CSV file. The file's contents must match its type.");
}

/** Turns one cell into text. Whole numbers keep every digit (phone numbers); dates become yyyy-mm-dd. */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return "";
    const ist = new Date(v.getTime() + 330 * 60_000);
    return ist.toISOString().slice(0, 10);
  }
  if (typeof v === "number") return Number.isInteger(v) && Math.abs(v) < 1e15 ? String(v) : String(Number(v.toPrecision(12)));
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return String(v).replace(/\u0000/g, "").trim().slice(0, IMPORT_LIMITS.maxCell);
}

/** Reads the first (or chosen) sheet: first non-empty row is the header row. */
export function parseSpreadsheet(buf: Buffer, fileName: string, wantedSheet?: string): ParsedSheet {
  if (buf.length === 0) throw new HttpError(400, "The file is empty.");
  if (buf.length > IMPORT_LIMITS.maxBytes) throw new HttpError(413, "The file is larger than 5 MB. Please split it into smaller files.");
  const fileType = sniff(buf, fileName);

  let wb: XLSX.WorkBook;
  try {
    wb =
      fileType === "csv"
        ? XLSX.read(buf.toString("utf8").replace(/^\uFEFF/, ""), { type: "string", raw: true, dense: true })
        : XLSX.read(buf, { type: "buffer", cellDates: true, cellFormula: false, cellHTML: false, cellStyles: false, dense: true, sheetRows: IMPORT_LIMITS.maxRows + 50 });
  } catch {
    throw new HttpError(422, "This file could not be read. If it is password-protected or damaged, save a fresh copy and try again.");
  }

  const sheetNames = wb.SheetNames.slice(0, 50);
  if (!sheetNames.length) throw new HttpError(422, "The file has no sheets.");
  const sheetName = wantedSheet && sheetNames.includes(wantedSheet) ? wantedSheet : sheetNames[0];
  const ws = wb.Sheets[sheetName];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "", blankrows: true });
  const firstRow = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;

  const numbered = grid
    .map((r, i) => ({ n: firstRow + i, cells: Array.isArray(r) ? r.map(cellText) : [] }))
    .filter((r) => r.cells.some((c) => c !== ""));
  const all = numbered.map((r) => r.cells);
  if (!all.length) throw new HttpError(422, `The sheet "${sheetName}" is empty.`);
  const width = Math.max(...all.map((r) => r.length));
  if (width > IMPORT_LIMITS.maxColumns) throw new HttpError(422, `The sheet has ${width} columns. Up to ${IMPORT_LIMITS.maxColumns} are supported; remove the ones you don't need.`);

  const seen = new Map<string, number>();
  const headers = Array.from({ length: width }, (_, i) => {
    let h = (all[0][i] ?? "").slice(0, 80) || `Column ${i + 1}`;
    const n = (seen.get(h) ?? 0) + 1;
    seen.set(h, n);
    if (n > 1) h = `${h} (${n})`;
    return h;
  });
  const body = all.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
  if (!body.length) throw new HttpError(422, "The sheet only has a header row. Add at least one row of data.");
  if (body.length > IMPORT_LIMITS.maxRows) {
    throw new HttpError(422, `The sheet has more than ${IMPORT_LIMITS.maxRows.toLocaleString("en-IN")} rows. Please split it into smaller files.`);
  }

  return {
    fileType,
    sheetNames,
    sheetName,
    headers,
    rows: body,
    rowNumbers: numbered.slice(1).map((r) => r.n),
  };
}
