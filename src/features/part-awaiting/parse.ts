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

// model year and OEM may be missing (Sheet1 has neither); they are filled from the workbook's lookup sheets
const OPTIONAL = new Set<keyof HoldRow>(["y", "o"]);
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
      if (i < 0 && !OPTIONAL.has(k)) throw new Error(`Column for "${k}" not found in header: ${head.filter(Boolean).join(" | ")}`);
      return [k, i];
    }),
  ) as Record<keyof HoldRow, number>;

  const out: HoldRow[] = [];
  for (const r of rows.slice(at + 1)) {
    const v = clean(r[idx.v]).toUpperCase();
    if (!v) continue;
    const yr = clean(r[idx.y]);
    const t = Number(clean(r[idx.t]));
    const d = day(r[idx.d]);
    const f = day(r[idx.f]);
    out.push({
      d,
      v,
      m: clean(r[idx.m]),
      y: /^\d{4}$/.test(yr) ? Number(yr) : yr,
      o: clean(r[idx.o]).toUpperCase(),
      p: clean(r[idx.p]),
      n: clean(r[idx.n]),
      f,
      // days taken as written; when blank but both dates are there, worked out from them
      t: clean(r[idx.t]) !== "" && Number.isFinite(t) ? t : d && f ? Math.round((Date.parse(f) - Date.parse(d)) / 86400000) : null,
    });
  }
  return out;
}

const key = (c: Cell) => clean(c).toUpperCase();
const headerOf = (rows: Cell[][], need: RegExp[]) => rows.slice(0, 10).find((r) => need.every((re) => r.some((c) => re.test(key(c)))));
const isRegister = (rows: Cell[][]) => !!headerOf(rows, [/^VEHICLE NO/, /^PARTS? NAME/]);

/**
 * PART AWAITING DATA workbook: the main register (first register sheet) plus Sheet1 (the newer entries, user's choice).
 * Blank model / model year / OEM come from the VEHICLE SHEET (vehicle → model, year) and the OEM SHEET (model → OEM).
 */
export function parseHoldWorkbook(sheets: { name: string; rows: Cell[][] }[]) {
  const main = sheets.find((s) => isRegister(s.rows));
  if (!main) throw new Error('No register sheet found (expected "VEHICLE NO." and "PARTS NAME" columns).');
  const used = [main, ...sheets.filter((s) => s !== main && /^sheet\s*1$/i.test(s.name) && isRegister(s.rows))];

  const vehicles = new Map<string, { m: string; y: string }>();
  const models = new Map<string, string>();
  for (const s of sheets) {
    const vh = headerOf(s.rows, [/^VEHICLE NO/, /^MODEL$/, /^YEAR$/]);
    if (vh && !isRegister(s.rows)) {
      const at = s.rows.indexOf(vh);
      const h = vh.map(key);
      const [vi, mi, yi] = [/^VEHICLE NO/, /^MODEL$/, /^YEAR$/].map((re) => h.findIndex((x) => re.test(x)));
      for (const r of s.rows.slice(at + 1)) if (key(r[vi])) vehicles.set(key(r[vi]).replace(/[^A-Z0-9]/g, ""), { m: clean(r[mi]), y: clean(r[yi]) });
    }
    const oh = headerOf(s.rows, [/^MODEL$/, /^OEM$/]);
    if (oh && !vh && !isRegister(s.rows)) {
      const at = s.rows.indexOf(oh);
      const h = oh.map(key);
      const [mi, oi] = [/^MODEL$/, /^OEM$/].map((re) => h.findIndex((x) => re.test(x)));
      for (const r of s.rows.slice(at + 1)) if (key(r[mi])) models.set(key(r[mi]), key(r[oi]));
    }
  }

  let filled = 0;
  const rows = used.flatMap((s) => parseHolds(s.rows));
  for (const r of rows) {
    const veh = vehicles.get(r.v.replace(/[^A-Z0-9]/g, ""));
    const before = `${r.m}|${r.y}|${r.o}`;
    if (!r.m && veh?.m) r.m = veh.m;
    if (r.y === "" && veh?.y) r.y = /^\d{4}$/.test(veh.y) ? Number(veh.y) : veh.y;
    if (!r.o && r.m) r.o = models.get(key(r.m)) ?? "";
    if (`${r.m}|${r.y}|${r.o}` !== before) filled++;
  }
  return { rows, sheets: used.map((s) => s.name), filled };
}
