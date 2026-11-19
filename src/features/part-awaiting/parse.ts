import { isoDate } from "@/features/ancillary/parse";
import { type Cell, text } from "@/utils/excel";

/** One part line from the Vehicle Hold For Parts sheet (short keys: the page loads every row). */
export interface HoldRow {
  d: string; // hold date, ISO
  v: string; // vehicle no.
  m: string; // vehicle model
  y: number | string; // model year
  o: string; // OEM
  p: string; // part name
  n: string; // part no.
  f: string; // fulfilment date, ISO, or "" if not yet
  t: number | null; // days taken, as written in the sheet
}

export interface HoldData {
  rows: HoldRow[];
  source: string;
  updatedAt: string;
}

const clean = (c: Cell) => text(c).replace(/\s+/g, " ").trim();
// Excel serial day → ISO (only when the cell came through as a plain number)
const day = (c: Cell) => (typeof c === "number" && c > 30000 && c < 80000 ? new Date(Date.UTC(1899, 11, 30) + c * 86400000).toISOString().slice(0, 10) : isoDate(typeof c === "string" ? clean(c).split(" ")[0] : c)); // a cell can hold the date typed twice: use the first

const COLS: [keyof HoldRow, RegExp][] = [
  ["d", /^DATE$/],
  ["v", /^VEHICLE NO/],
  ["m", /^VEHICLE MODEL/],
  ["y", /^MODEL YEAR/],
  ["o", /^OEM/],
  ["p", /^PARTS? NAME/],
  ["n", /^PARTS? NO/],
  ["f", /^FUL+FIL+MENT/],
  ["t", /^TIME TAKEN/],
];

/** Rows of the first sheet → part lines. Blank rows are dropped; names trimmed; text dates read as day/month/year. */
export function parseHolds(rows: Cell[][]): HoldRow[] {
  const at = rows.findIndex((r) => r.some((c) => /^VEHICLE NO/.test(clean(c).toUpperCase())));
  if (at < 0) throw new Error('Header row not found (expected a "VEHICLE NO." column).');
  const head = rows[at].map((c) => clean(c).toUpperCase());
  const idx = Object.fromEntries(
    COLS.map(([k, re]) => {
      const i = head.findIndex((h) => re.test(h));
      if (i < 0) throw new Error(`Column for "${k}" not found in header: ${head.filter(Boolean).join(" | ")}`);
      return [k, i];
    }),
  ) as Record<keyof HoldRow, number>;

  const out: HoldRow[] = [];
  for (const r of rows.slice(at + 1)) {
    const v = clean(r[idx.v]).toUpperCase();
    if (!v) continue;
    const yr = clean(r[idx.y]);
    const t = Number(clean(r[idx.t]));
    out.push({
      d: day(r[idx.d]),
      v,
      m: clean(r[idx.m]),
      y: /^\d{4}$/.test(yr) ? Number(yr) : yr,
      o: clean(r[idx.o]).toUpperCase(),
      p: clean(r[idx.p]),
      n: clean(r[idx.n]),
      f: day(r[idx.f]),
      t: clean(r[idx.t]) !== "" && Number.isFinite(t) ? t : null,
    });
  }
  return out;
}
