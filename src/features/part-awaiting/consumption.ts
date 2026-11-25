import { key, type PoData } from "@/features/po/parse";
import type { HoldRow } from "./parse";

/**
 * Each hold line's part consumption: units used in the PO Dashboard's last 90 days (Issue + Soft Issue + Trip Advance).
 * Matched like the PO Dashboard matches Part Awaiting: part no. first, then the part name. Null = part not in the stock ledger.
 */
export function holdConsumption(rows: HoldRow[], parts: PoData["parts"]): (number | null)[] {
  const byNo = new Map<string, number>();
  const byName = new Map<string, number>();
  for (const p of parts) {
    const used = Number(p[4]);
    if (key(p[1]) && !byNo.has(key(p[1]))) byNo.set(key(p[1]), used);
    if (key(p[0]) && !byName.has(key(p[0]))) byName.set(key(p[0]), used);
  }
  return rows.map((r) => (r.n ? byNo.get(key(r.n)) : undefined) ?? byName.get(key(r.p)) ?? null);
}
