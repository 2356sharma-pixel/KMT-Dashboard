import { type Cell, text } from "@/utils/excel";

export interface StockItem {
  name: string;
  group: string;
  /** part numbers: the Code exactly as written (user's choice, even "fog 24v"), plus Alias values that look like numbers */
  numbers: string[];
}

/** Matching key for a part name: case, spacing and punctuation ignored. */
export const nameKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "");

/** An alias counts as a part number when it is one token containing a digit (e.g. 580525200108, B12TM10000). */
const looksLikeNumber = (s: string) => /\d/.test(s) && /^[A-Z0-9./-]+$/i.test(s);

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
    const c = stripGroup(text(r[code]), grp >= 0 ? text(r[grp]) : "").trim();
    const nums = [...(c ? [c] : []), ...text(r[alias]).split(/\s*,\s*/).filter(looksLikeNumber)];
    const k = nameKey(n);
    const item = byKey.get(k) ?? byKey.set(k, { name: n, group: grp >= 0 ? text(r[grp]) : "", numbers: [] }).get(k)!;
    for (const x of nums) if (!item.numbers.includes(x)) item.numbers.push(x);
  }
  return [...byKey.values()];
}

/**
 * Several Stock Summary files (the statement is split by period because one file got too big): one list, an item that
 * appears in more than one file counted once, its part numbers from every file kept.
 */
export function mergeStock(lists: StockItem[][]): StockItem[] {
  const byKey = new Map<string, StockItem>();
  for (const it of lists.flat()) {
    const k = nameKey(it.name);
    const have = byKey.get(k);
    if (!have) byKey.set(k, { ...it, numbers: [...it.numbers] });
    else for (const x of it.numbers) if (!have.numbers.includes(x)) have.numbers.push(x);
  }
  return [...byKey.values()];
}
