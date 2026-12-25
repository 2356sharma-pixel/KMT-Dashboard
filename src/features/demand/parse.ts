import type { Cell } from "@/utils/excel";

/**
 * Parts demand analysis (ADR-059), built the way the user's reference dashboard was: Outward Register [4199] lines
 * issued to a vehicle that is in Vehicle Listing [4206]. Stock transfers, workshop expenses and party sales name no
 * listed vehicle, so they drop out. Value is the register's Total Amount; a part's price is its value ÷ quantity.
 */
export type DemandPart = { part: string; code: string; jg: string; price: number } & Record<string, number | string>;
export type DemandData = {
  updatedAt: string;
  from: string; // yyyy-mm-dd, the register's "Form Date"
  to: string; // its "To Date"
  months: string[]; // yyyy-mm, from → to; q01/v01 is months[0]
  parts: DemandPart[];
  vparts: { k: string; reg: string; office: string; model: string; year: string; vt: string; sold: string; it: number[][] }[];
  pmodels: { k: string; d: number[][] }[];
  models: { name: string; veh: number }[];
  sources: string[];
};

const text = (c: Cell) => (c instanceof Date ? c.toISOString() : String(c ?? "")).trim();
const num = (c: Cell) => (typeof c === "number" ? c : Number(String(c ?? "").replace(/,/g, "")) || 0);
const r2 = (x: number) => Math.round(x * 100) / 100;
const pad = (i: number) => String(i + 1).padStart(2, "0");
const ymd = (c: Cell) => (c instanceof Date ? c.toISOString().slice(0, 10) : /^\d{4}-\d\d-\d\d/.test(text(c)) ? text(c).slice(0, 10) : "");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmon = (c: Cell) => { const d = ymd(c); return d ? `${d.slice(8)}-${MON[+d.slice(5, 7) - 1]}-${d.slice(0, 4)}` : ""; };

/** "Form Date: 01/01/26  , To Date:  30/11/26" → ["2026-01-01", "2026-11-30"] */
export function registerPeriod(rows: Cell[][]): [string, string] {
  for (const r of rows.slice(0, 15)) {
    const m = r.map(text).join(" ").match(/Form Date:\s*(\d\d)\/(\d\d)\/(\d\d)\s*,\s*To Date:\s*(\d\d)\/(\d\d)\/(\d\d)/i);
    if (m) return [`20${m[3]}-${m[2]}-${m[1]}`, `20${m[6]}-${m[5]}-${m[4]}`];
  }
  throw new Error('Outward Register: the "Form Date ... To Date ..." line was not found.');
}

const header = (rows: Cell[][], need: string[], what: string) => {
  const at = rows.findIndex((r) => need.every((n) => r.some((c) => text(c) === n)));
  if (at < 0) throw new Error(`${what}: header row with ${need.join(", ")} not found.`);
  const h = rows[at].map(text);
  return { at, col: (n: string) => h.indexOf(n) };
};

export function buildDemandData(outRows: Cell[][], vehRows: Cell[][], sources: string[] = []): DemandData {
  const [from, to] = registerPeriod(outRows);
  const months: string[] = [];
  for (let y = +from.slice(0, 4), m = +from.slice(5, 7); `${y}-${String(m).padStart(2, "0")}` <= to.slice(0, 7); m === 12 ? (y++, (m = 1)) : m++)
    months.push(`${y}-${String(m).padStart(2, "0")}`);

  const V = header(vehRows, ["Vehicle No.", "Registration No.", "Model"], "Vehicle Listing");
  const vc = ["Office", "Vehicle No.", "Registration No.", "Model", "Year", "Vehicle Type", "Sold Date"].map(V.col);
  const vehicles = new Map<string, Cell[]>();
  for (const r of vehRows.slice(V.at + 1)) if (text(r[vc[1]])) vehicles.set(text(r[vc[1]]), r);

  const O = header(outRows, ["Ref Date", "Particulars", "Item Code", "Item Name", "Job Group", "Inward Qty", "Total Amount"], "Outward Register");
  const [cDate, cVeh, cCode, cName, cJg, cQty, cAmt] = ["Ref Date", "Particulars", "Item Code", "Item Name", "Job Group", "Inward Qty", "Total Amount"].map(O.col);

  const partIdx = new Map<string, number>();
  const parts: { part: string; code: string; jgs: Map<string, number>; q: number[]; v: number[] }[] = [];
  const byVeh = new Map<string, Map<number, number[][]>>(); // vehicle → part → [qty, value] per month
  for (const r of outRows.slice(O.at + 1)) {
    const d = ymd(r[cDate]), veh = text(r[cVeh]), qty = num(r[cQty]);
    const m = months.indexOf(d.slice(0, 7));
    if (m < 0 || !vehicles.has(veh) || qty <= 0) continue;
    const part = text(r[cName]), code = text(r[cCode]).replace(/^(.+)\1(?= \d+$)/, "$1"), // the ERP doubles the group: "GeneralGeneral 00075"
       k = `${part}|${code}`, amt = num(r[cAmt]);
    let i = partIdx.get(k);
    if (i === undefined) { partIdx.set(k, (i = parts.length)); parts.push({ part, code, jgs: new Map(), q: months.map(() => 0), v: months.map(() => 0) }); }
    const p = parts[i], jg = text(r[cJg]);
    p.q[m] += qty; p.v[m] += amt; p.jgs.set(jg, (p.jgs.get(jg) ?? 0) + 1);
    const pv = byVeh.get(veh) ?? byVeh.set(veh, new Map()).get(veh)!;
    const cell = pv.get(i) ?? pv.set(i, months.map(() => [0, 0])).get(i)!;
    cell[m][0] += qty; cell[m][1] += amt;
  }

  // a model bought in a different year is its own row, like the reference
  const modelOf = (veh: string) => { const r = vehicles.get(veh)!; return `${text(r[vc[3]]) || "?"} · bought ${text(r[vc[4]]) || "?"}`; };
  const vehCount = new Map<string, number>();
  for (const veh of byVeh.keys()) vehCount.set(modelOf(veh), (vehCount.get(modelOf(veh)) ?? 0) + 1);
  const models = [...vehCount].map(([name, veh]) => ({ name, veh })).sort((a, b) => b.veh - a.veh || a.name.localeCompare(b.name));
  const mIdx = new Map(models.map((m, i) => [m.name, i]));

  const pm = parts.map(() => new Map<number, number[]>()); // part → model → qty per month
  const vparts = [...byVeh].map(([veh, pv]) => {
    const r = vehicles.get(veh)!, mi = mIdx.get(modelOf(veh))!;
    const it = [...pv].map(([i, cells]) => {
      const row = [i];
      cells.forEach(([q, v], m) => { if (q) row.push(m + 1, r2(q), Math.round(v)); });
      const mq = pm[i].get(mi) ?? pm[i].set(mi, months.map(() => 0)).get(mi)!;
      cells.forEach(([q], m) => { mq[m] += q; });
      return row;
    });
    return { k: veh, reg: text(r[vc[2]]) || veh, office: text(r[vc[0]]), model: text(r[vc[3]]), year: text(r[vc[4]]), vt: text(r[vc[5]]), sold: dmon(r[vc[6]]), it };
  });

  const out: DemandPart[] = parts.map((p) => {
    const qt = p.q.reduce((a, b) => a + b, 0), vt = p.v.reduce((a, b) => a + b, 0);
    const jg = [...p.jgs].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    const o: DemandPart = { part: p.part, code: p.code, jg, price: qt ? r2(vt / qt) : 0 };
    months.forEach((_, m) => { o["q" + pad(m)] = r2(p.q[m]); o["v" + pad(m)] = r2(p.v[m]); });
    return o;
  });
  const pmodels = parts.map((p, i) => ({
    k: `${p.part}|${p.code}`,
    d: [...pm[i]].map(([mi, qs]) => { const row = [mi]; qs.forEach((q, m) => { if (q) row.push(m + 1, r2(q)); }); return row; }),
  }));
  return { updatedAt: new Date().toISOString(), from, to, months, parts: out, vparts, pmodels, models, sources };
}
