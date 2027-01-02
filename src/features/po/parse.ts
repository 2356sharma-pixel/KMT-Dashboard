import { isoDate } from "@/features/ancillary/parse";
import { stripGroup } from "@/features/part-life/stock";
import { type Cell, text } from "@/utils/excel";

/** Ledger transaction: [ISO date, particulars, nature, in, out, balance, amount (₹ of the line), make] */
type Tx = [string, string, string, number, number, number, number?, string?, string?]; // ... amount, make, bill no
interface LedgerPart {
  name: string;
  no: string;
  close: number;
  tx: Tx[];
}
interface Order {
  d: string;
  tokens: string[]; // "580525200108|Tie Rod End SIGNA|" -> ["580525200108", "Tie Rod End SIGNA"]
  q: number;
}
interface PoLine {
  poNo: string;
  d: string;
  supplier: string;
  item: string;
  balance: number;
}
/** A PO line that has had a receipt: [supplier, item, PO date, last MRN date] (ISO dates) */
/** A PO line that has had a receipt: [supplier, item, PO date, last MRN date (ISO), PO rate (₹/unit), make, received value (₹)] */
export type Receipt = [supplier: string, item: string, po: string, mrn: string, rate?: number, make?: string, value?: number];
/** [count, average, median, fastest, slowest] in days */
type LeadStats = [number, number, number, number, number];
interface Awaiting {
  d: string;
  veh: string;
  part: string;
  no: string;
  f: string;
}

/** The page's data, in the shape the user's PO dashboard template reads (ADR-022). */
export interface PoData {
  meta: { ps: string; pe: string; w0: string; rp: string; aw: string; base: string; nparts: number; nled: number };
  /** one row per part; column order = `col` in public/legacy/po.html */
  parts: (string | number)[][];
  /** open part-awaiting entries: [vehicle, part, part no, since dd/mm/yyyy, days to the ledger end (the page recounts to today), part key, earlier waits for the same part: [date, vehicle, fulfilled, days][]] */
  held: (string | number | (string | number)[][])[][];
  veh: string[];
  nat: string[];
  /** last 90 days of ledger lines per part key: [day offset from base, particulars index, nature index, in, out, balance] */
  /** last 90 days per part: [day, particulars, nature, in, out, balance, bill no] */
  led: Record<string, (number | string)[][]>;
  /** every Part Awaiting entry per part key, newest first: [awaited on, vehicle, fulfilled on, days taken] */
  aw: Record<string, (string | number)[][]>;
  /** vendor lead time = last MRN date - PO date, per PO line received (ADR-038). Missing until the PO import runs again. */
  lead?: {
    all: LeadStats;
    /** [vendor, ...LeadStats, parts, 90% arrived within (days), received value ₹, per month [avg | "", lines][],
     *  open orders [lines, oldest waiting days]] slowest average first */
    vendors: (string | number | (string | number)[] | (number | "")[][] | (number | (string | number)[][])[])[][];
    /** the six full months before the register's end month, "yyyy-mm"; a lead time counts in its receipt (last MRN) month */
    months?: string[];
    /** whole register, per month: [avg | "", lines] */
    monthly?: (number | "")[][];
    /** [part, vendor, ...LeadStats, last received dd/mm/yyyy, average PO rate ₹ | "", make of the latest receipt] */
    parts: (string | number)[][];
  };
  /** order list (ADR-054): part key → the fastest vendor for that part when 2+ vendors delivered it: [vendor, avg days, lines] */
  fast?: Record<string, (string | number)[]>;
  /** parts bought from 2+ vendors in the last 6 months (ADR-051): part key → inward lines, newest first:
   *  [vendor, inward date dd/mm/yyyy, qty, price per unit (amount / qty), make] */
  vin?: Record<string, (string | number)[][]>;
  updatedAt: string;
  sources: string[];
}

const USAGE = new Set(["Material Issue", "Soft Issue", "Material Trip Advance"]);
const isReceipt = (nature: string) => nature.includes("MRN") && !nature.includes("Short");
export const key = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, "");
const dmy = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const num = (c: Cell) => (typeof c === "number" ? c : Number(text(c).replace(/,/g, "")) || 0);
const firstDate = (s: string) => {
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/g);
  return m ? m.map((x) => isoDate(x)) : [];
};

/** Stock Ledger [4182]: one block per item ("  NAME[PART NO]"), then its lines, ending with Closing Balance. */
export function parseLedger(rows: Cell[][]) {
  const head = rows.slice(0, 12).flat().map((c) => text(c)).find((t) => /Form Date/i.test(t)) ?? "";
  const [from, to] = firstDate(head);
  if (!from || !to) throw new Error('Stock Ledger: "Form Date … To Date …" line not found.');
  const parts: LedgerPart[] = [];
  let cur: LedgerPart | null = null;
  for (const r of rows) {
    const a = text(r[0]);
    if (/Jobgroup/i.test(text(r[9])) && a) {
      const m = a.match(/^(.*)\[([^\]]*)\]$/);
      const group = text(r[9]).replace(/^Jobgroup\s*:\s*/i, "");
      cur = { name: (m ? m[1] : a).trim(), no: m ? stripGroup(m[2].trim(), group).trim() : "", close: 0, tx: [] };
      parts.push(cur);
    } else if (!cur) continue;
    else if (a === "Closing Balance") cur.close = num(r[12]);
    else if (a !== "Opening Balance" && text(r[4]) && !/^Alias/i.test(text(r[4]))) {
      cur.tx.push([isoDate(r[2]), text(r[3]), text(r[4]), num(r[9]), num(r[11]), num(r[12]), num(r[13]), text(r[5]), text(a)]);
    }
  }
  if (!parts.length) throw new Error("Stock Ledger: no item blocks found.");
  return { from, to, parts };
}

/** PO_Register [4618]: open lines (Balance MRN Qty > 0). */
export function parsePoRegister(rows: Cell[][]) {
  const at = rows.findIndex((r) => r.some((c) => text(c) === "PO No") && r.some((c) => text(c) === "Item Name"));
  if (at < 0) throw new Error('PO Register: header row with "PO No" and "Item Name" not found.');
  const h = rows[at].map((c) => text(c));
  const c = (n: string) => h.findIndex((x) => x === n);
  const [po, d, sup, item, bal, lastMrn, rate, make, recQty] = ["PO No", "PO Date", "Supplier", "Item Name", "Balance MRN Qty", "Last MRN Date", "Rate", "Make", "Received Qty"].map(c);
  if ([po, d, item, bal].some((i) => i < 0)) throw new Error("PO Register: PO No, PO Date, Item Name or Balance MRN Qty column missing.");
  const to = firstDate(rows.slice(0, at).flat().map((x) => text(x)).join(" "))[1] ?? "";
  const lines: PoLine[] = [];
  const received: Receipt[] = [];
  for (const r of rows.slice(at + 1)) {
    if (!text(r[po])) continue;
    const pd = isoDate(r[d]), md = lastMrn < 0 ? "" : isoDate(r[lastMrn]);
    // a receipt dated before its PO is a typing error, not a lead time
    if (pd && md && md >= pd) {
      const rt = rate < 0 ? 0 : num(r[rate]);
      received.push([text(r[sup]) || "(no supplier)", text(r[item]), pd, md, rt, make < 0 ? "" : text(r[make]), recQty < 0 ? 0 : rt * num(r[recQty])]);
    }
    if (num(r[bal]) <= 0) continue;
    lines.push({ poNo: text(r[po]), d: isoDate(r[d]), supplier: text(r[sup]), item: text(r[item]), balance: num(r[bal]) });
  }
  return { to, lines, received };
}

const tokens = (s: string) => s.split(/\||\s+-\s+/).map((x) => x.trim()).filter(Boolean);

/** R PARTS: the dated order book (DATE + Parts Name + Order Qty) and the lists headed "DATE:-dd/mm/yyyy". */
export function parseOrders(sheets: Cell[][][]): Order[] {
  const out: Order[] = [];
  for (const rows of sheets) {
    const at = rows.findIndex((r) => r.some((c) => text(c).toUpperCase() === "DATE") && r.some((c) => /^PARTS NAME$/i.test(text(c))));
    if (at >= 0) {
      const h = rows[at].map((c) => text(c).toUpperCase());
      const [d, n, q] = ["DATE", "PARTS NAME", "ORDER QTY"].map((x) => h.indexOf(x));
      for (const r of rows.slice(at + 1)) if (text(r[n]) && isoDate(r[d])) out.push({ d: isoDate(r[d]), tokens: tokens(text(r[n])), q: num(r[q]) });
      continue;
    }
    const dated = rows.slice(0, 2).flat().map((c) => text(c)).find((t) => /DATE\s*:-?\s*\d/i.test(t));
    const hi = rows.findIndex((r) => r.some((c) => /^PARTS NAME$/i.test(text(c))));
    if (!dated || hi < 0) continue;
    const d = firstDate(dated)[0];
    const h = rows[hi].map((c) => text(c).toUpperCase());
    const [n, q] = ["PARTS NAME", "ORDER QTY"].map((x) => h.indexOf(x));
    for (const r of rows.slice(hi + 1)) if (text(r[n])) out.push({ d, tokens: tokens(text(r[n])), q: num(r[q]) });
  }
  return out;
}

/** PART AWAITING DATA: every sheet with VEHICLE NO. and PARTS NAME columns. */
export function parseAwaiting(sheets: Cell[][][]): Awaiting[] {
  const out: Awaiting[] = [];
  for (const rows of sheets) {
    const at = rows.findIndex((r) => r.some((c) => /^VEHICLE NO/i.test(text(c))) && r.some((c) => /^PARTS NAME/i.test(text(c))));
    if (at < 0) continue;
    const h = rows[at].map((c) => text(c).toUpperCase());
    const c = (re: RegExp) => h.findIndex((x) => re.test(x));
    const [d, v, p, n, f] = [/^DATE/, /^VEHICLE NO/, /^PARTS NAME/, /^PARTS NO/, /^FUL+FIL+MENT/].map(c);
    for (const r of rows.slice(at + 1)) {
      const veh = text(r[v]).replace(/\s+/g, "").toUpperCase();
      const dd = isoDate(r[d]);
      if (!veh || !dd) continue;
      out.push({ d: dd, veh, part: text(r[p]).replace(/\s+/g, " ").trim(), no: text(r[n]).trim(), f: isoDate(typeof r[f] === "string" ? r[f].trim().split(/\s+/)[0] : r[f]) });
    }
  }
  return out;
}

const stats = (days: number[]): LeadStats => {
  const s = [...days].sort((a, b) => a - b), n = s.length, m = n >> 1;
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return [n, r1(s.reduce((a, x) => a + x, 0) / n), r1(n % 2 ? s[m] : (s[m - 1] + s[m]) / 2), s[0], s[n - 1]];
};
/** Vendor lead time (days from PO date to last MRN date): overall, per vendor, and per part + vendor (ADR-038, 053, 054). */
export function leadTimes(received: Receipt[], to = "", open: PoLine[] = []): PoData["lead"] {
  if (!received.length) return undefined;
  const group = (k: (r: Receipt) => string) => {
    const m = new Map<string, Receipt[]>();
    for (const r of received) (m.get(k(r)) ?? m.set(k(r), []).get(k(r))!).push(r);
    return [...m.values()];
  };
  const days = (rs: Receipt[]) => rs.map((r) => daysBetween(r[2], r[3]));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  // the six full months before the month the register ends in; a lead time counts in the month its goods arrived
  const ym = (shift: number) => new Date(Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1 + shift, 1)).toISOString().slice(0, 7);
  const months = /^\d{4}-\d{2}/.test(to) ? [-6, -5, -4, -3, -2, -1].map(ym) : [];
  /** per month: [average days or "", lines] */
  const byMonth = (rs: Receipt[]) =>
    months.map((m) => {
      const d = rs.filter((r) => r[3].startsWith(m)).map((r) => daysBetween(r[2], r[3]));
      return [d.length ? r1(d.reduce((a, x) => a + x, 0) / d.length) : "", d.length] as [number | "", number];
    });
  // 90% of the vendor's lines arrived within this many days: how dependable it is, next to the average
  const p90 = (d: number[]) => [...d].sort((a, b) => a - b)[Math.max(0, Math.ceil(d.length * 0.9) - 1)];
  // open orders (KMT pending window) per vendor: [lines, days the oldest has been waiting, [PO no, PO date, part, qty pending, days][]]
  const pending = new Map<string, [number, number, (string | number)[][]]>();
  for (const l of open) {
    if (!(l.d >= KMT_PENDING_FROM) || !l.supplier) continue;
    const p = pending.get(l.supplier) ?? [0, 0, []];
    const age = to ? daysBetween(l.d, to) : 0;
    p[2].push([l.poNo, dmy(l.d), l.item, l.balance, age]);
    pending.set(l.supplier, [p[0] + 1, Math.max(p[1], age), p[2].sort((a, b) => (b[4] as number) - (a[4] as number))]);
  }
  const latest = (rs: Receipt[]) => [...rs].sort((a, b) => a[3].localeCompare(b[3])).pop()!;
  return {
    all: stats(days(received)),
    months,
    monthly: byMonth(received),
    vendors: group((r) => r[0])
      .map((rs) => [
        rs[0][0], ...stats(days(rs)), new Set(rs.map((r) => key(r[1]))).size,
        p90(days(rs)), Math.round(rs.reduce((a, r) => a + (r[6] ?? 0), 0)), byMonth(rs), pending.get(rs[0][0]) ?? [0, 0],
      ])
      .sort((a, b) => (b[2] as number) - (a[2] as number)),
    parts: group((r) => `${key(r[1])}|${r[0]}`)
      .map((rs) => {
        const rated = rs.filter((r) => (r[4] ?? 0) > 0);
        return [rs[0][1], rs[0][0], ...stats(days(rs)), dmy(latest(rs)[3]), rated.length ? Math.round((rated.reduce((a, r) => a + r[4]!, 0) / rated.length) * 100) / 100 : "", latest(rs)[5] ?? ""];
      })
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  };
}

/** A KML back-order line still pending: part no, description, order date (ISO), order number, pending qty. */
export interface BackOrder { no: string; desc: string; d: string; orderNo: string; qty: number }

/** KML "Back Order" export (OTC Sales Back Order): every line with a pending quantity (ADR-048). */
/** The quantity column of a KML back order: its name changes with the export ("Pending Qty", "Requested Qty", "QTY"). */
const BO_QTY = ["Pending Qty", "Requested Qty", "QTY"];
/** A KML back order header row: "Part No" plus one of the quantity columns. */
export const isBackOrderHeader = (r: Cell[]) => r.some((c) => text(c) === "Part No") && r.some((c) => BO_QTY.includes(text(c)));

export function parseBackOrder(rows: Cell[][]): BackOrder[] {
  const at = rows.findIndex(isBackOrderHeader);
  if (at < 0) throw new Error(`Back Order: header row with "Part No" and a quantity column (${BO_QTY.join(", ")}) not found.`);
  const h = rows[at].map((c) => text(c));
  const [no, desc, d, orderNo, status] = ["Part No", "Part Desc", "Order Date", "Order Number", "Order Item Status"].map((n) => h.indexOf(n));
  // pending-only exports ("Requested Qty", "QTY") list only lines still pending
  const qty = h.findIndex((c) => BO_QTY.includes(c));
  if ([no, qty].some((i) => i < 0)) throw new Error("Back Order: Part No or Pending Qty column missing.");
  const out: BackOrder[] = [];
  for (const r of rows.slice(at + 1)) {
    if (!text(r[no]) || num(r[qty]) <= 0) continue;
    if (status >= 0 && /cancel|close|complete/i.test(text(r[status]))) continue;
    out.push({ no: text(r[no]), desc: desc < 0 ? "" : text(r[desc]), d: d < 0 ? "" : isoDate(r[d]), orderNo: orderNo < 0 ? "" : text(r[orderNo]), qty: num(r[qty]) });
  }
  return out;
}

/**
 * KMT pending ("on order") counts only PO Register lines dated from this day (user, 2026-12-05): the register now covers
 * six months and older open lines are not real pending orders. Lead times still use every received line.
 */
export const KMT_PENDING_FROM = "2026-11-01";

/** All figures, with the rules of the user's PO dashboard template (ADR-022). */
export function buildPoData(
  ledger: ReturnType<typeof parseLedger>,
  register: ReturnType<typeof parsePoRegister>,
  orders: Order[],
  awaiting: Awaiting[],
  sources: string[],
  backOrders: BackOrder[] = [],
): PoData {
  const { from, to, parts } = ledger;
  const w0 = addDays(to, -90);
  const w30 = addDays(to, -30);
  const w180 = addDays(to, -183); // "last 6 months" of vendor changes
  const vinOf: Record<string, (string | number)[][]> = {};
  const base = `${from.slice(0, 4)}-01-01`;

  // part lookups: by part no, and by name
  const byNo = new Map<string, number[]>();
  const byName = new Map<string, number[]>();
  const push = (m: Map<string, number[]>, k: string, i: number) => k && (m.get(k) ?? m.set(k, []).get(k)!).push(i);
  parts.forEach((p, i) => {
    push(byNo, key(p.no), i);
    push(byName, key(p.name), i);
  });
  const ordersOf: Order[][] = parts.map(() => []);
  for (const o of orders) {
    const hit = new Set<number>([...(o.tokens.length > 1 ? (byNo.get(key(o.tokens[0])) ?? []) : []), ...o.tokens.flatMap((t) => byName.get(key(t)) ?? [])]);
    for (const i of hit) ordersOf[i].push(o);
  }
  const pending: PoLine[][] = parts.map(() => []);
  for (const l of register.lines) {
    if (!(l.d >= KMT_PENDING_FROM)) continue; // older (or undated) open lines are not counted as pending
    const i = (byName.get(key(l.item)) ?? [])[0];
    if (i !== undefined) pending[i].push(l);
  }
  // fallback vendor when the ledger has no supplier MRN: the PO Register's latest receipt, else its latest PO, by part name
  const regVend: string[] = parts.map(() => "");
  const regDate: string[] = parts.map(() => "");
  for (const [sup, item, , mrn] of register.received) {
    const i = (byName.get(key(item)) ?? [])[0];
    if (i !== undefined && sup && mrn >= regDate[i]) [regVend[i], regDate[i]] = [sup, mrn];
  }
  const poDate: string[] = parts.map(() => "");
  for (const l of register.lines) {
    const i = (byName.get(key(l.item)) ?? [])[0];
    if (i === undefined || regDate[i] || !l.supplier || l.d < poDate[i]) continue;
    [regVend[i], poDate[i]] = [l.supplier, l.d]; // never received: whom it was last ordered from
  }
  // KML back orders: by part number, else by name (as the ledger spells it)
  const kmlOf: BackOrder[][] = parts.map(() => []);
  // numbers written inside a ledger part name, e.g. "CLUTCH PLATE 395 BS6 TATA 4625 ( 272425200247 )": 5+ digit tokens
  const nameTokens = new Map<string, Set<number>>();
  parts.forEach((p, i) => {
    for (const t of new Set(String(p.name ?? "").match(/\d{5,}/g) ?? [])) (nameTokens.get(t) ?? nameTokens.set(t, new Set()).get(t)!).add(i);
  });
  // when the exact number and the name miss: a revision suffix (268081100139J1 → 268081100139), else a number found
  // in exactly one ledger part name (two or more = ambiguous, no match)
  const looseNo = (raw: unknown) => {
    const k = key(raw);
    const base = /^(\d{6,})[A-Z]{1,2}\d{0,2}$/.exec(k)?.[1];
    if (base && byNo.has(base)) return byNo.get(base)![0];
    const hit = nameTokens.get(k);
    return hit?.size === 1 ? [...hit][0] : undefined;
  };
  for (const b of backOrders) {
    const i = byNo.get(key(b.no))?.[0] ?? byName.get(key(b.desc))?.[0] ?? looseNo(b.no);
    if (i !== undefined) kmlOf[i].push(b);
  }
  const awOf: Awaiting[][] = parts.map(() => []);
  const awPart = (a: Awaiting) => (a.no ? byNo.get(key(a.no))?.[0] : undefined) ?? byName.get(key(a.part))?.[0] ?? (a.no ? looseNo(a.no) : undefined);
  for (const a of awaiting) {
    const i = awPart(a);
    if (i !== undefined) awOf[i].push(a);
  }

  const vehIdx = new Map<string, number>();
  const veh: string[] = [];
  const nat: string[] = [];
  const led: PoData["led"] = {};
  const awLed: PoData["aw"] = {};
  let nled = 0;

  const rows = parts.map((p, i) => {
    const used = p.tx.filter((t) => USAGE.has(t[2]));
    const v3 = used.filter((t) => t[0] >= w0).reduce((s, t) => s + t[4], 0);
    const v30 = used.filter((t) => t[0] >= w30).reduce((s, t) => s + t[4], 0);
    const d15 = (v3 / 90) * 15;
    const stock = p.close;
    const oq = Math.max(0, Math.ceil(d15 - Math.max(stock, 0) - 1e-9));
    const crit = v3 <= 0 ? "NON-MOVING" : stock <= 0 ? "CRITICAL" : stock / (v3 / 90) < 15 ? "HIGH" : stock / (v3 / 90) < 30 ? "MEDIUM" : "LOW";
    const ratio = v3 > 0 ? v30 / (v3 / 3) : 0;
    const trend = v3 <= 0 ? "" : v3 < 3 ? "TOO FEW ISSUES TO JUDGE" : ratio >= 1.5 ? "RISING - 15 DAY QTY MAY BE LOW" : ratio <= 0.5 ? "FALLING" : "STEADY";
    // vendor = the last receipt from a real supplier; "KMT Non Bill" is an internal receipt without a bill, not a vendor
    const mrn = p.tx.filter((t) => t[2] === "Material MRN" && !/non\s*-?\s*bill/i.test(t[1]));
    const vend = mrn.length ? mrn[mrn.length - 1][1].trim() : regVend[i];
    // every supplier inward of the last 6 months, kept only when more than one vendor supplied the part
    const inward = mrn.filter((t) => t[0] >= w180 && t[3] > 0);
    if (new Set(inward.map((t) => t[1].trim())).size > 1)
      vinOf[String(i)] = [...inward].reverse().map((t) => [t[1].trim(), dmy(t[0]), t[3], t[6] ? Math.round((t[6] / t[3]) * 100) / 100 : "", t[7] ?? ""]);

    const os = ordersOf[i];
    const lord = os.map((o) => o.d).sort().pop() ?? "";
    const lastQ = os.filter((o) => o.d === lord).reduce((s, o) => s + o.q, 0);
    const recv = lord ? p.tx.filter((t) => isReceipt(t[2]) && t[0] >= lord).reduce((s, t) => s + t[3], 0) : 0;
    const ostat = !lord ? "NO ORDER" : recv === 0 ? "PENDING" : recv < lastQ ? "PART RECEIVED" : "RECEIVED";

    const pl = [...pending[i]].sort((a, b) => a.d.localeCompare(b.d));
    const kmtq = pl.reduce((s, l) => s + l.balance, 0);
    const bo = [...kmlOf[i]].sort((a, b) => a.d.localeCompare(b.d));
    const kmlq = bo.reduce((s, l) => s + l.qty, 0);
    const net = Math.max(0, oq - kmtq - kmlq);

    const aw = awOf[i];
    const awl = aw.map((a) => a.d).sort().pop() ?? "";

    const k = String(i);
    if (aw.length) awLed[k] = [...aw].sort((x, y) => y.d.localeCompare(x.d)).map((a) => [dmy(a.d), a.veh, dmy(a.f), a.f ? daysBetween(a.d, a.f) : ""]);
    const recent = p.tx.filter((t) => t[0] >= w0);
    if (recent.length) {
      led[k] = recent.map((t) => {
        if (!vehIdx.has(t[1])) vehIdx.set(t[1], veh.push(t[1]) - 1);
        let n = nat.indexOf(t[2]);
        if (n < 0) n = nat.push(t[2]) - 1;
        return [daysBetween(base, t[0]), vehIdx.get(t[1])!, n, t[3], t[4], t[5], t[8] ?? ""];
      });
      nled += recent.length;
    }
    return [
      p.name, p.no, crit, stock, v3, v30, Math.round(d15 * 100) / 100, oq, net, trend, vend,
      dmy(lord), lord ? daysBetween(lord, to) : -1, ostat,
      kmlq, dmy(bo[0]?.d ?? ""), kmtq, dmy(pl[0]?.d ?? ""), pl[0]?.supplier ?? "", bo[0]?.orderNo ?? "", pl[0]?.poNo ?? "",
      aw.length, new Set(aw.map((a) => a.veh)).size, dmy(awl), k,
    ];
  });

  // same part = same part no, or the same name when the entry has no number
  const samePart = (a: Awaiting, b: Awaiting) => (a.no && b.no ? key(a.no) === key(b.no) : key(a.part) === key(b.part));
  const held = awaiting
    .filter((a) => !a.f) // also holds newer than the ledger, so both dashboards count the same vehicles
    .map((a) => {
      const i = awPart(a);
      const history = awaiting
        .filter((b) => b !== a && samePart(a, b))
        .sort((x, y) => y.d.localeCompare(x.d))
        .map((b) => [dmy(b.d), b.veh, dmy(b.f), b.f ? daysBetween(b.d, b.f) : ""]);
      return [a.veh, a.part, a.no, dmy(a.d), Math.max(0, daysBetween(a.d, to)), i === undefined ? "" : String(i), history];
    });

  const lead = leadTimes(register.received, register.to, register.lines);
  // fastest vendor per order-list part, matched by name like the PO Register lines
  const fast: Record<string, (string | number)[]> = {};
  const lpByName = new Map<string, (string | number)[][]>();
  for (const r of lead?.parts ?? []) (lpByName.get(key(r[0])) ?? lpByName.set(key(r[0]), []).get(key(r[0]))!).push(r);
  parts.forEach((p, i) => {
    const vs = lpByName.get(key(p.name));
    if (!vs || vs.length < 2) return;
    const best = [...vs].sort((a, b) => (a[3] as number) - (b[3] as number) || (b[2] as number) - (a[2] as number))[0];
    fast[String(i)] = [best[1], best[3], best[2]];
  });

  return {
    meta: { ps: dmy(from), pe: dmy(to), w0: dmy(w0), rp: dmy(register.to), aw: dmy(awaiting.map((a) => a.d).sort().pop() ?? ""), base, nparts: parts.length, nled },
    parts: rows,
    held,
    veh,
    nat,
    led,
    aw: awLed,
    lead,
    fast,
    vin: vinOf,
    updatedAt: new Date().toISOString(),
    sources,
  };
}
