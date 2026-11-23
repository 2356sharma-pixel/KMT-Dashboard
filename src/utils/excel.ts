import { Readable } from "node:stream";
import ExcelJS from "exceljs";

export type Cell = string | number | Date | null;

/** Plain value of an ExcelJS cell: formulas give their result, rich text gives its text. */
export function cellValue(v: ExcelJS.CellValue): Cell {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number" || v instanceof Date) return v;
  if (typeof v === "boolean") return String(v);
  if ("richText" in v) return v.richText.map((t) => t.text).join("");
  if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
  if ("text" in v) return String(v.text);
  return null;
}

/**
 * All rows of the first sheet as arrays of plain values (index 0 = column A).
 * Streams the file: the ERP exports carry ~30k merged cells, which make ExcelJS's
 * normal loader take minutes. A merged value appears only in its first cell.
 */
export async function readRows(file: ArrayBuffer | Buffer): Promise<Cell[][]> {
  const buf = Buffer.isBuffer(file) ? file : Buffer.from(file);
  const rows: Cell[][] = [];
  await eachRow(Readable.from([buf]), (values, number) => {
    rows[number - 1] = values;
  });
  return Array.from(rows, (r) => r ?? []);
}

/** Rows of every sheet in the workbook, in sheet order. */
export async function readSheets(file: ArrayBuffer | Buffer): Promise<Cell[][][]> {
  return (await readNamedSheets(file)).map((s) => s.rows);
}

/** Every sheet with its name (for workbooks where the sheet name says what it holds). */
export async function readNamedSheets(file: ArrayBuffer | Buffer): Promise<{ name: string; rows: Cell[][] }[]> {
  const buf = Buffer.isBuffer(file) ? file : Buffer.from(file);
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([buf]), {
    sharedStrings: "cache",
    styles: "cache",
    hyperlinks: "ignore",
    worksheets: "emit",
    entries: "emit",
  });
  const sheets: { name: string; rows: Cell[][] }[] = [];
  for await (const ws of reader) {
    const rows: Cell[][] = [];
    for await (const row of ws) rows[row.number - 1] = (row.values as ExcelJS.CellValue[]).slice(1).map(cellValue);
    sheets.push({ name: String((ws as unknown as { name?: string }).name ?? "").trim(), rows: Array.from(rows, (r) => r ?? []) });
  }
  return sheets;
}

/** Calls `fn` for every row of the first sheet without keeping the sheet in memory (for 70 MB reports). */
export async function eachRow(input: Readable, fn: (values: Cell[], number: number) => void) {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(input, {
    sharedStrings: "cache",
    styles: "cache", // needed to recognise date cells
    hyperlinks: "ignore",
    worksheets: "emit",
    entries: "emit",
  });
  for await (const ws of reader) {
    for await (const row of ws) fn((row.values as ExcelJS.CellValue[]).slice(1).map(cellValue), row.number);
    return;
  }
  throw new Error("The workbook has no sheets.");
}

export const text = (c: Cell) => (c == null ? "" : String(c).replace(/\s+/g, " ").trim());

export function num(c: Cell): number {
  const n = typeof c === "number" ? c : Number(text(c).replace(/,/g, ""));
  if (!Number.isFinite(n)) throw new Error(`Expected a number, got "${text(c)}".`);
  return n;
}
