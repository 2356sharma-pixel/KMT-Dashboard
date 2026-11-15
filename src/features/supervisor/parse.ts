import { type Cell, num, readRows, text } from "@/utils/excel";
import type { RegisterCheck, SupervisorData, SupervisorRow, VehicleRow } from "./types";

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LATE_MIN = 3 * 24 * 60;

// Same person under an older name in some monthly reports (noted in the original dashboard's data check).
const ALIASES: Record<string, string> = { "Sandeep Kumar (GDNI)": "Manish Jha (GDNI)" };
const canonical = (name: string) => ALIASES[name] ?? name;

const REPORT_HEADER = [
  "Sr. No.", "Supervisor", "No of Vehicles", "Avg. Veh / Per Day",
  "Avg. TAT (Certification Complete - Job Activation) Out", "Avg Cost Per Jobsheet",
  "ORM Pending", "No. of Red Jobs", "No of Jobs higher than 3 Days",
  "% of Jobsheet higher than 3 Days", "Vehicle Breakdown",
];

/** "3 Days 0 : 33" → 4353 minutes. */
export function tatMinutes(s: string): number {
  const m = /^(\d+)\s*Days?\s*(\d+)\s*:\s*(\d+)$/i.exec(s.trim());
  if (!m) throw new Error(`Unreadable TAT "${s}" (expected like "3 Days 0 : 33").`);
  return Number(m[1]) * 1440 + Number(m[2]) * 60 + Number(m[3]);
}

/** "28.01 %" → 28.01 */
export function percent(s: string): number {
  const m = /^(-?[\d.]+)\s*%$/.exec(s.trim());
  if (!m) throw new Error(`Unreadable percentage "${s}" (expected like "28.01 %").`);
  return Number(m[1]);
}

const isHeader = (r: Cell[]) => text(r[0]) === "Sr. No.";

function checkHeader(r: Cell[], where: string) {
  const got = REPORT_HEADER.map((_, i) => text(r[i]));
  const bad = REPORT_HEADER.findIndex((h, i) => got[i] !== h);
  if (bad >= 0) {
    throw new Error(`${where}: column ${bad + 1} should be "${REPORT_HEADER[bad]}" but is "${got[bad]}".`);
  }
}

function reportRow(r: Cell[], where: string): SupervisorRow {
  try {
    const tat = text(r[4]);
    const pct = text(r[9]);
    return {
      name: canonical(text(r[1])),
      jobs: num(r[2]),
      perday: num(r[3]),
      tat_text: tat,
      tat_min: tatMinutes(tat),
      cost: num(r[5]),
      orm: num(r[6]),
      red: num(r[7]),
      gt3: num(r[8]),
      pct_text: pct,
      pct: percent(pct),
      bd: num(r[10]),
    };
  } catch (e) {
    throw new Error(`${where}, supervisor "${text(r[1])}": ${(e as Error).message}`);
  }
}

/** Supervisor rows between a header row and the "Grand Total" row. */
function readBlock(rows: Cell[][], headerAt: number, where: string): SupervisorRow[] {
  checkHeader(rows[headerAt], where);
  const out: SupervisorRow[] = [];
  for (let i = headerAt + 1; i < rows.length; i++) {
    const r = rows[i];
    if (/^Grand Total/i.test(text(r[0]))) return out;
    if (isHeader(r) || /MONTH$/i.test(text(r[0]))) break;
    if (text(r[1])) out.push(reportRow(r, where));
  }
  throw new Error(`${where}: no "Grand Total" row after the supervisors.`);
}

/** Master sheet: month blocks ("JAN MONTH", header, supervisors, Grand Total) stacked vertically. */
export function parseMaster(rows: Cell[][]): { months: string[]; monthly: SupervisorData["monthly"] } {
  const months: string[] = [];
  const monthly: SupervisorData["monthly"] = {};
  for (let i = 0; i < rows.length; i++) {
    const title = text(rows[i][0]);
    const m = /^([A-Z]+)\s+MONTH$/i.exec(title);
    if (!m) continue;
    const mon = MONTH_ABBR.find((a) => m[1].toUpperCase().startsWith(a.toUpperCase()));
    if (!mon) throw new Error(`Master sheet: unknown month "${title}".`);
    if (months.includes(mon)) throw new Error(`Master sheet: ${mon} appears twice.`);
    if (!isHeader(rows[i + 1] ?? [])) throw new Error(`Master sheet: "${title}" is not followed by the column header row.`);
    months.push(mon);
    for (const row of readBlock(rows, i + 1, `Master sheet, ${mon}`)) {
      (monthly[row.name] ??= {})[mon] = row;
    }
  }
  if (!months.length) throw new Error('Master sheet: no month blocks found (expected titles like "JAN MONTH").');
  return { months, monthly };
}

/** Combined report: one header row, supervisors, Grand Total. */
export function parseCombined(rows: Cell[][]): SupervisorData["combined"] {
  const at = rows.findIndex(isHeader);
  if (at < 0) throw new Error('Combined report: header row ("Sr. No.", "Supervisor", …) not found.');
  const combined: SupervisorData["combined"] = {};
  for (const row of readBlock(rows, at, "Combined report")) combined[row.name] = row;
  return combined;
}

function columns(rows: Cell[][], names: string[], where: string) {
  const at = rows.findIndex((r) => names.every((n) => r.some((c) => text(c) === n)));
  if (at < 0) throw new Error(`${where}: header row with ${names.map((n) => `"${n}"`).join(", ")} not found.`);
  const idx = Object.fromEntries(names.map((n) => [n, rows[at].findIndex((c) => text(c) === n)]));
  return { at, idx };
}

/** Vehicle No. → model and model year, from the Vehicle Listing. */
export function parseVehicleListing(rows: Cell[][]): Map<string, { model: string; year: string }> {
  const { at, idx } = columns(rows, ["Vehicle No.", "Model", "Year"], "Vehicle Listing");
  const out = new Map<string, { model: string; year: string }>();
  for (const r of rows.slice(at + 1)) {
    const no = text(r[idx["Vehicle No."]]);
    // Model names kept exactly as the ERP writes them (some contain double spaces).
    const model = String(r[idx["Model"]] ?? "").trim();
    if (no && model) out.set(no, { model, year: text(r[idx["Year"]]) });
  }
  return out;
}

const asDate = (c: Cell) => (c instanceof Date ? c : null);

/**
 * Vehicle model/year rows from the Jobsheet Register: jobsheets counted in their In Date month,
 * TAT = Completion Date − In Date, "late" = above 3 days. Verified against the original dashboard.
 */
export function parseRegister(
  rows: Cell[][],
  vehicles: Map<string, { model: string; year: string }>,
  months: string[],
  monthly: SupervisorData["monthly"],
): { year: number; veh: VehicleRow[]; check: RegisterCheck } {
  const names = ["Job Sheet No", "In Date", "Vehicle No", "Supervisor Name", "Completion Date"];
  const { at, idx } = columns(rows, names, "Jobsheet Register");
  const period = rows.slice(0, at).map((r) => text(r[0])).find((t) => /To Date:/.test(t)) ?? "";
  const ym = /To Date:\s*\d{2}\/\d{2}\/(\d{4})/.exec(period);
  if (!ym) throw new Error('Jobsheet Register: period line ("From Date: … To Date: dd/mm/yyyy") not found.');
  const year = Number(ym[1]);

  const known = new Set(Object.keys(monthly));
  const agg = new Map<string, VehicleRow>();
  const counts = new Map<string, number>();
  let vehiclesMissing = 0;
  let noSupervisor = 0;
  let registerJobs = 0;

  for (const r of rows.slice(at + 1)) {
    if (!text(r[idx["Job Sheet No"]]).startsWith("JS/")) continue;
    const sup = canonical(text(r[idx["Supervisor Name"]]));
    if (!sup) noSupervisor++;
    if (!known.has(sup)) continue;
    const start = asDate(r[idx["In Date"]]);
    if (!start || start.getUTCFullYear() !== year) continue;
    const mi = months.indexOf(MONTH_ABBR[start.getUTCMonth()]);
    if (mi < 0) continue;
    registerJobs++;
    const cKey = `${sup}|${mi}`;
    counts.set(cKey, (counts.get(cKey) ?? 0) + 1);

    const done = asDate(r[idx["Completion Date"]]);
    if (!done) continue;
    const v = vehicles.get(text(r[idx["Vehicle No"]]));
    if (!v) {
      vehiclesMissing++;
      continue;
    }
    const mins = (done.getTime() - start.getTime()) / 60000;
    const key = [sup, mi, v.model, v.year].join("|");
    const row = agg.get(key) ?? [sup, mi, v.model, v.year, 0, 0, 0];
    row[4]++;
    if (mins > LATE_MIN) row[5]++;
    row[6] += mins;
    agg.set(key, row);
  }

  const veh = [...agg.values()].map((r): VehicleRow => [r[0], r[1], r[2], r[3], r[4], r[5], Math.round(r[6] * 100) / 100]);
  let matched = 0;
  let compared = 0;
  let reportJobs = 0;
  const differences: string[] = [];
  for (const [sup, byMonth] of Object.entries(monthly)) {
    months.forEach((mon, mi) => {
      const rep = byMonth[mon]?.jobs;
      if (rep == null) return;
      compared++;
      reportJobs += rep;
      const reg = counts.get(`${sup}|${mi}`) ?? 0;
      if (reg === rep) matched++;
      else differences.push(`${sup} ${mon}: register ${reg}, report ${rep}`);
    });
  }
  return { year, veh, check: { matched, compared, registerJobs, reportJobs, vehiclesMissing, noSupervisor, differences } };
}

export interface SupervisorFiles {
  master: ArrayBuffer | Buffer;
  combined: ArrayBuffer | Buffer;
  register: ArrayBuffer | Buffer;
  vehicleListing: ArrayBuffer | Buffer;
}

export async function parseSupervisorFiles(files: SupervisorFiles): Promise<SupervisorData> {
  const [masterRows, combinedRows, registerRows, listingRows] = await Promise.all([
    readRows(files.master), readRows(files.combined), readRows(files.register), readRows(files.vehicleListing),
  ]);
  const { months, monthly } = parseMaster(masterRows);
  const combined = parseCombined(combinedRows);
  const { year, veh, check } = parseRegister(registerRows, parseVehicleListing(listingRows), months, monthly);
  return { months, year, monthly, combined, veh, check };
}
