// Imports Part Life: every 91158 Spare Detail report in a folder + FILE/Jobsheet Register + FILE/Vehicle Listing.
// Usage: npm run import:part-life [-- <folder>]   (default: ./Part Life). Takes a few minutes for six years.
import { createReadStream, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildKm, dayNumber, LABELS, type Label, partLife } from "@/features/part-life/km";
import { summarize } from "@/features/part-life/stats";
import { mergeStock, nameKey, parseStockSummary } from "@/features/part-life/stock";
import { E, type Event, isMarkedLabour, LABOUR_NATURE, type PartFile, type PartLifeIndex, type Vehicle } from "@/features/part-life/types";
import { parseVehicleListing } from "@/features/supervisor/parse";
import { savePartLife } from "@/services/partLifeStore";
import { type Cell, eachRow, readRows, text } from "@/utils/excel";

// The four agreed cases from km_reading.py (TESTS). The last two use the all-parts KM pool (ADR-013);
// km_reading.py's own run used one part's readings and got 148529 and 315115.
const AGREED: Array<[string, string, number, Label]> = [
  ["3399RJ47GA", "2026-08-02 12:50:19", 375497, "BILL"],
  ["3665RJ47GA", "2021-12-02", 85839, "SAME-DAY"],
  ["1995RJ47GA", "2021-01-08 11:40:00", 149173, "ESTIMATED"],
  ["2335RJ47GA", "2025-09-05 17:43:00", 314889, "CORRECTED"],
];

const dir = path.resolve(process.argv[2] ?? path.join(process.env.DATA_FOLDERS_ROOT ?? process.cwd(), "Part Life"));
const fileDir = path.join(dir, "FILE");

/** Every matching file: the Jobsheet Register and Stock Summary come split by period (one file got too big). */
function pickAll(folder: string, label: string, re: RegExp) {
  const hits = readdirSync(folder).filter((f) => re.test(f) && !f.startsWith("~$")).sort();
  if (!hits.length) throw new Error(`No ${label} in ${folder}.`);
  return hits.map((f) => path.join(folder, f));
}

function pick(folder: string, label: string, re: RegExp) {
  const hits = readdirSync(folder).filter((f) => re.test(f) && !f.startsWith("~$"));
  if (hits.length !== 1) throw new Error(`Expected exactly one ${label} in ${folder}, found ${hits.length ? hits.join(", ") : "none"}.`);
  return path.join(folder, hits[0]);
}

/** Number from a cell; NaN when blank or not a number. */
const numOrNaN = (c: Cell) => {
  if (typeof c === "number") return c;
  const s = text(c).replace(/,/g, "");
  return s === "" ? NaN : Number(s);
};

function headerMap(row: Cell[], need: string[], where: string) {
  const idx: Record<string, number> = {};
  for (const h of need) {
    idx[h] = row.findIndex((c) => text(c) === h);
    if (idx[h] < 0) throw new Error(`${where}: column "${h}" not found in the header row.`);
  }
  return idx;
}

async function main() {
  const started = Date.now();
  const reports = readdirSync(dir).filter((f) => /^91158.*\.xlsx$/i.test(f) && !f.startsWith("~$")).sort();
  if (!reports.length) throw new Error(`No 91158 Spare Detail reports (91158*.xlsx) in ${dir}.`);
  const registerFiles = pickAll(fileDir, "Jobsheet Register (jobsheet register*.xlsx)", /^jobsheet register.*\.xlsx$/i);
  const listingFile = pick(fileDir, "Vehicle Listing (vehicle listing*.xlsx)", /^vehicle listing.*\.xlsx$/i);
  const stockFiles = pickAll(fileDir, "Stock Summary Statement (stock summary*.xlsx)", /^stock summary.*\.xlsx$/i);
  // The part list = store items issued to vehicles, with name and part number (ADR-016), from every Stock Summary file.
  const stockLists = [];
  for (const f of stockFiles) stockLists.push(parseStockSummary(await readRows(readFileSync(f))));
  const stock = mergeStock(stockLists).filter((s) => !isMarkedLabour(s.name));
  const stockByKey = new Map(stock.map((s, i) => [nameKey(s.name), i]));

  // ---- vehicles and register readings
  const listing = parseVehicleListing(await readRows(readFileSync(listingFile)));
  const jobs = new Map<string, Array<{ t: number; k: number }>>();
  for (const registerFile of registerFiles) {
    const regRows = await readRows(readFileSync(registerFile));
    const regAt = regRows.findIndex((r) => r.some((c) => text(c) === "Km Reading") && r.some((c) => text(c) === "Vehicle No"));
    if (regAt < 0) throw new Error(`Jobsheet Register ${path.basename(registerFile)}: header row with "Vehicle No" and "Km Reading" not found.`);
    const rc = headerMap(regRows[regAt], ["Vehicle No", "In Date", "Km Reading"], `Jobsheet Register ${path.basename(registerFile)}`);
    for (const r of regRows.slice(regAt + 1)) {
      const no = text(r[rc["Vehicle No"]]);
      const d = r[rc["In Date"]];
      const k = numOrNaN(r[rc["Km Reading"]]);
      if (!no || !(d instanceof Date) || !(k > 0)) continue;
      (jobs.get(no) ?? jobs.set(no, []).get(no)!).push({ t: dayNumber(d), k });
    }
  }

  // ---- every spare line, column by column
  const vehId = new Map<string, number>();
  const veh: Array<{ no: string; model: string; branch: string }> = [];
  const spareId = new Map<string, number>();
  const spareName: string[] = [];
  const branchId = new Map<string, number>();
  const branches: string[] = [];
  const LV: number[] = [], LS: number[] = [], LT: number[] = [], LB: number[] = [], LR: number[] = [], LA: number[] = [], LBr: number[] = [];
  const LW: boolean[] = []; // booked as Workshop Maintenance (labour)
  const NEED = ["Branch", "Bill Date", "Vehicle", "Vehicle Model", "Nature", "Spare", "KM Reading", "Rate", "Amt"];

  for (const f of reports) {
    const t0 = Date.now();
    let col: Record<string, number> | null = null;
    let lines = 0;
    await eachRow(createReadStream(path.join(dir, f)), (v) => {
      if (!col) {
        if (v.some((c) => text(c) === "Spare") && v.some((c) => text(c) === "Bill Date")) col = headerMap(v, NEED, f);
        return;
      }
      const no = text(v[col.Vehicle]);
      const spare = text(v[col.Spare]);
      const d = v[col["Bill Date"]];
      if (!no || !spare || !(d instanceof Date)) return; // title, group and subtotal rows
      let vi = vehId.get(no);
      if (vi === undefined) {
        vehId.set(no, (vi = veh.length));
        veh.push({ no, model: "", branch: "" });
      }
      veh[vi].model = text(v[col["Vehicle Model"]]) || veh[vi].model;
      veh[vi].branch = text(v[col.Branch]) || veh[vi].branch;
      let si = spareId.get(spare);
      if (si === undefined) {
        spareId.set(spare, (si = spareName.length));
        spareName.push(spare);
      }
      LV.push(vi);
      LS.push(si);
      LT.push(dayNumber(d));
      LB.push(numOrNaN(v[col["KM Reading"]]));
      LR.push(numOrNaN(v[col.Rate]) || 0);
      LA.push(numOrNaN(v[col.Amt]) || 0);
      const br = text(v[col.Branch]);
      let bi = branchId.get(br);
      if (bi === undefined) {
        branchId.set(br, (bi = branches.length));
        branches.push(br);
      }
      LBr.push(bi);
      LW.push(text(v[col.Nature]) === LABOUR_NATURE);
      lines++;
    });
    if (!col) throw new Error(`${f}: header row with "Bill Date" and "Spare" not found.`);
    console.log(`Read ${f}: ${lines.toLocaleString("en-IN")} lines in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  const N = LV.length;

  // ---- KM for every line, truck by truck (km_reading.build_km)
  const byVeh = Array.from({ length: N }, (_, i) => i).sort((a, b) => LV[a] - LV[b] || LT[a] - LT[b] || a - b);
  const KM = new Float64Array(N).fill(NaN);
  const LAB = new Uint8Array(N);
  for (let s = 0; s < N; ) {
    let e = s;
    while (e < N && LV[byVeh[e]] === LV[byVeh[s]]) e++;
    const idx = byVeh.slice(s, e);
    const res = buildKm(idx.map((i) => ({ t: LT[i], bill: LB[i] })), jobs.get(veh[LV[idx[0]]].no) ?? []);
    idx.forEach((i, p) => {
      KM[i] = res.km[p];
      LAB[i] = LABELS.indexOf(res.label[p]);
    });
    s = e;
  }
  console.log(`KM worked out for ${veh.length.toLocaleString("en-IN")} trucks`);

  const vehicles: Vehicle[] = veh.map((v) => {
    const l = listing.get(v.no);
    return { no: v.no, model: l?.model || v.model, year: l?.year ?? "", branch: v.branch };
  });

  // ---- changes and life, part by part, truck by truck (km_reading.part_life)
  const stockOf = spareName.map((n) => stockByKey.get(nameKey(n)) ?? -1);
  const SI = (i: number) => stockOf[LS[i]];
  const byItem = byVeh.filter((i) => SI(i) >= 0).sort((a, b) => SI(a) - SI(b) || LV[a] - LV[b] || LT[a] - LT[b] || a - b);
  const parts: PartFile[] = stock.map((item, id) => ({ id, name: item.name, events: [] }));
  const lineCount = new Array<number>(stock.length).fill(0);
  const M = byItem.length;
  for (let s = 0; s < M; ) {
    let e = s;
    while (e < M && SI(byItem[e]) === SI(byItem[s]) && LV[byItem[e]] === LV[byItem[s]]) e++;
    const sp = SI(byItem[s]);
    // Workshop Maintenance (labour) lines stay in the KM pool above but are never part changes
    const idx = byItem.slice(s, e).filter((i) => !LW[i]);
    s = e;
    if (!idx.length) continue;
    lineCount[sp] += idx.length;
    for (const c of partLife(idx.map((i) => ({ t: LT[i], km: KM[i], bill: LB[i], rate: LR[i] })))) {
      const i = idx[c.line];
      const ev: Event = [LV[i], Math.floor(LT[i]), c.n, KM[i], LAB[i], c.life, c.days, LR[i], LA[i], LB[i], LBr[i]] as Event;
      parts[sp].events.push(ev);
    }
  }

  const kmSplit = Object.fromEntries(LABELS.map((l) => [l, 0])) as Record<Label, number>;
  LAB.forEach((l) => kmSplit[LABELS[l]]++);

  const agreedTests = AGREED.map(([vehicle, when, wantKm, wantLabel]) => {
    const t = dayNumber(new Date(`${when.replace(" ", "T")}Z`));
    const vi = vehId.get(vehicle);
    let best = -1;
    if (vi !== undefined) {
      for (let i = 0; i < N; i++) {
        if (LV[i] !== vi || Math.floor(LT[i]) !== Math.floor(t)) continue;
        if (best < 0 || Math.abs(LT[i] - t) < Math.abs(LT[best] - t)) best = i;
      }
    }
    return {
      vehicle, when, wantKm, wantLabel,
      gotKm: best >= 0 && Number.isFinite(KM[best]) ? KM[best] : null,
      gotLabel: best >= 0 ? LABELS[LAB[best]] : null,
    };
  });

  const days = LT.reduce((m, t) => [Math.min(m[0], t), Math.max(m[1], t)], [Infinity, -Infinity]);
  const iso = (d: number) => new Date(Math.floor(d) * 86400000).toISOString().slice(0, 10);
  const changesByMonth: Record<string, number> = {};
  for (const p of parts) for (const ev of p.events) {
    const m = iso(ev[E.day]).slice(0, 7);
    changesByMonth[m] = (changesByMonth[m] ?? 0) + 1;
  }
  // model + year group of each truck, so the page can list only parts fitted on the chosen models / years
  const modelYears: string[] = [];
  const myOf = new Map<string, number>();
  const vehMy = vehicles.map((v) => {
    const k = `${v.model}\t${v.year}`;
    if (!myOf.has(k)) myOf.set(k, modelYears.push(k) - 1);
    return myOf.get(k)!;
  });
  const index: PartLifeIndex = {
    updatedAt: new Date().toISOString(),
    sources: [...reports, ...[...registerFiles, listingFile, ...stockFiles].map((f) => path.join("FILE", path.basename(f)))],
    from: iso(days[0]),
    to: iso(days[1]),
    labels: [...LABELS],
    kmSplit,
    branches,
    vehicles,
    parts: parts.filter((p) => p.events.length).map((p) => {
      const s = summarize(p.events, vehicles);
      return {
        id: p.id,
        name: p.name,
        // stock Code/Alias, plus a long number written in the name, or one in brackets: "GUIDE PLATE BS4 ( 5447782 )"
        partNo: [...new Set([...stock[p.id].numbers, ...(p.name.match(/\d{8,}|(?<=\(\s*)\d{5,}(?=\s*\))/g) ?? [])])].join(", "),
        lines: lineCount[p.id],
        vehicles: s.vehicles,
        changes: s.changes,
        avgFirst: s.avgFirst,
        avgAfter: s.avgAfter,
        costPerKm: s.costPerKm,
        my: [...new Set(p.events.map((ev) => vehMy[ev[E.veh]]))].sort((a, b) => a - b),
      };
    }),
    changesByMonth,
    modelYears,
    agreedTests,
  };
  await savePartLife(index, parts.filter((p) => p.events.length));

  const matched = new Set(stockOf.filter((x) => x >= 0)).size;
  console.log(`Imported ${N.toLocaleString("en-IN")} lines, ${index.from} to ${index.to}.`);
  console.log(`Stock items: ${stock.length}; matched to spare lines: ${matched}; listed with changes: ${index.parts.length}.`);
  console.log("KM source:", Object.entries(kmSplit).map(([k, v]) => `${k} ${v.toLocaleString("en-IN")}`).join(" | "));
  for (const a of agreedTests) {
    const pass = a.gotKm === a.wantKm && a.gotLabel === a.wantLabel;
    console.log(`${pass ? "PASS" : "FAIL"} ${a.vehicle} ${a.when}: expected ${a.wantKm} ${a.wantLabel}, got ${a.gotKm} ${a.gotLabel}`);
  }
  console.log(`Done in ${((Date.now() - started) / 60000).toFixed(1)} min.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
