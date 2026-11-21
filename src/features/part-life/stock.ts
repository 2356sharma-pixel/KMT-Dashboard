import { type Cell, text } from "@/utils/excel";

export interface StockItem {
  name: string;
  group: string;
  /** part numbers: the Code, plus Alias values that look like numbers */
  numbers: string[];
}

/** Matching key for a part name: case, spacing and punctuation ignored. */
export const nameKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "");

/** A code or alias counts as a part number when it is one token containing a digit (e.g. 580525200108, B12TM10000). */
const looksLikeNumber = (s: string) => /\d/.test(s) && /^[A-Z0-9./-]+$/i.test(s);

/**
 * Part numbers in a Code: the whole code when it is one token ("580525200108"), BPW numbers typed with
 * commas ("02,6010,35,60" -> "02.6010.35.60"), or a long number inside a text code ("KIT 000063 ABS VALVE KIT").
 */
export function codeNumbers(code: string): string[] {
  const c = code.trim();
  if (looksLikeNumber(c)) return [c];
  if (/^\d+(,\d+)+$/.test(c)) return [c.replace(/,/g, ".")];
  return c.split(/\s+/).filter((t) => /\d{6,}/.test(t) && looksLikeNumber(t));
}

/** The ERP export puts the group name (often twice) before some codes: "GeneralGeneral 00073", "Body Body 00085", "Body] [Body 00047" → the code. */
export const stripGroup = (code: string, group: string) =>
  (group ? code.replace(new RegExp(`^(?:[\\s[\\]]*${group.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})+[\\s[\\]]+`, "i"), "") : code)
    // same pattern with an older group name: "RadiatorRadiator 00417" (item since moved to Brake)
    .replace(/^([A-Z].{2,}?)[\s[\]]*\1[\s[\]]+(?=\S+$)/i, "");

/**
 * Stock Summary Statement [4184]: the store items issued to vehicles (ADR-016).
 * Item rows have a numeric S.No; store and group heading rows do not.
 */
export function parseStockSummary(rows: Cell[][]): StockItem[] {
  const at = rows.findIndex((r) => ["S.No", "Code", "Name"].every((h) => r.some((c) => text(c) === h)));
  if (at < 0) throw new Error('Stock Summary: header row with "S.No", "Code" and "Name" not found.');
  const col = (h: string) => rows[at].findIndex((c) => text(c) === h);
  const [sno, grp, code, name, alias] = ["S.No", "Jobgroup", "Code", "Name", "Alias"].map(col);
  if (name < 0 || code < 0) throw new Error('Stock Summary: "Code" or "Name" column missing.');

  const byKey = new Map<string, StockItem>();
  for (const r of rows.slice(at + 1)) {
    if (!/^\d+$/.test(text(r[sno]))) continue;
    const n = text(r[name]);
    if (!n) continue;
    const nums = [...codeNumbers(stripGroup(text(r[code]), grp >= 0 ? text(r[grp]) : "")), ...text(r[alias]).split(/\s*,\s*/).filter(looksLikeNumber)];
    const k = nameKey(n);
    const item = byKey.get(k) ?? byKey.set(k, { name: n, group: grp >= 0 ? text(r[grp]) : "", numbers: [] }).get(k)!;
    for (const x of nums) if (!item.numbers.includes(x)) item.numbers.push(x);
  }
  return [...byKey.values()];
}
