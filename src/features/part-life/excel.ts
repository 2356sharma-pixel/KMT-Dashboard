import ExcelJS from "exceljs";
import { LABELS } from "./km";
import { cpkm, fmtDay, ordinal, type Summary } from "./stats";
import { E, type Event, type Vehicle } from "./types";

// Layout and wording follow the user's reference workbook (CLUTCH_PLATE_LIFE_VEHICLEWISE 380 DIA.xlsx).
const HEAD_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D3239" } } as const;
const HEAD_FONT = { bold: true, size: 10, color: { argb: "FFFFFFFF" }, name: "Arial" };
const RED = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4C7BE" } } as const;
const num = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : x);

function header(ws: ExcelJS.Worksheet, cells: string[]) {
  const row = ws.addRow(cells);
  row.eachCell((c) => {
    c.fill = HEAD_FILL;
    c.font = HEAD_FONT;
    c.alignment = { vertical: "middle", wrapText: true };
  });
  cells.forEach((h, i) => (ws.getColumn(i + 1).width = Math.max(ws.getColumn(i + 1).width ?? 0, 11, Math.min(26, h.length + 2))));
  return row;
}

function title(ws: ExcelJS.Worksheet, text: string, note?: string) {
  ws.addRow([text]).font = { bold: true, size: 13 };
  if (note) ws.addRow([note]).font = { italic: true, size: 10 };
  ws.addRow([]);
}

/** The reference workbook's four sheets plus KM CORRECTIONS, for one part and the chosen filters. */
export async function partLifeWorkbook(partName: string, s: Summary, vehicles: Vehicle[], branches: string[], filterText: string) {
  const wb = new ExcelJS.Workbook();
  const maxN = s.maxN;
  const short = partName.replace(/\s*\(.*$/, "").trim().toUpperCase() || partName;
  const corrected = s.byVehicle.flatMap((v) => v.changes).filter((e) => LABELS[e[E.label]] !== "BILL");

  // 1. LIFE BY VEHICLE — one row per vehicle, fitments side by side
  const ws1 = wb.addWorksheet("LIFE BY VEHICLE", { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
  const h1 = ["Branch", "Vehicle", "Vehicle Model", "MODEL YEAR", "Spare"];
  for (let n = 1; n <= maxN; n++) {
    h1.push(...(n === 1 ? [] : ["BRANCH"]), `${ordinal(n)} BILL DATE`, `${ordinal(n)} KM READING`, ...(n <= 2 ? ["LIFE"] : []), "RATE", "CPKM");
  }
  header(ws1, h1);
  for (const v of s.byVehicle) {
    const info = vehicles[v.veh];
    const cells: Array<string | number | null> = [branches[v.branch], info.no, info.model, info.year, partName];
    const red: number[] = [];
    for (let n = 1; n <= maxN; n++) {
      const e = v.changes.find((c) => c[E.n] === n);
      const width = (n === 1 ? 0 : 1) + 2 + (n <= 2 ? 1 : 0) + 2;
      if (!e) {
        cells.push(...new Array(width).fill(null));
        continue;
      }
      if (n > 1) cells.push(branches[e[E.branch]]);
      cells.push(fmtDay(e[E.day]), num(e[E.km]));
      if (n <= 2) {
        if (e[E.life] != null && e[E.life]! <= 0) red.push(cells.length + 1);
        cells.push(num(e[E.life]));
      }
      cells.push(e[E.rate], cpkm(e));
    }
    const row = ws1.addRow(cells);
    for (const c of red) row.getCell(c).fill = RED;
  }

  // 2. SUMMARY
  const ws2 = wb.addWorksheet("SUMMARY");
  title(
    ws2,
    `${short} - AVERAGE LIFE AT EVERY FITMENT`,
    `All ${s.vehicles} vehicles. First life = km reading at the first fitment. Second life = second km reading minus first, and so on. ` +
      `Only positive lives are counted. ${corrected.length} km readings were missing or impossible and have been filled with the agreed KM method - see the KM CORRECTIONS sheet. Filters: ${filterText}.`,
  );
  header(ws2, ["FITMENT", "VEHICLES REACHING IT", "AVERAGE LIFE (KM)", "TOTAL KM COVERED", "AVG COST / KM (Rs.)", "SHARE OF FLEET"]);
  for (const f of s.fitments) {
    const row = ws2.addRow([
      f.fitment === "ALL" ? "ALL CHANGES (2ND ONWARDS)" : `${ordinal(f.fitment)} LIFE`,
      f.vehicles,
      num(f.avgLife),
      f.totalKm,
      f.fitment === "ALL" ? null : num(f.costPerKm),
      f.share,
    ]);
    row.getCell(6).numFmt = "0.0%";
    if (f.fitment === "ALL") row.font = { bold: true };
  }

  // 3. MODEL + YEAR AVERAGE
  const ws3 = wb.addWorksheet("MODEL + YEAR AVERAGE");
  title(ws3, `${short} - AVERAGE LIFE BY VEHICLE MODEL AND MODEL YEAR`);
  header(ws3, [
    "VEHICLE MODEL", "MODEL YEAR", "VEHICLES", "AVG FIRST LIFE (KM)", "AVG LIFE AFTER CHANGE (KM)", "CHANGES COUNTED",
    ...Array.from({ length: Math.max(0, maxN - 1) }, (_, i) => `AVG ${ordinal(i + 2)} LIFE (KM)`),
  ]);
  for (const m of s.modelYear) {
    ws3.addRow([m.model, m.year, m.vehicles, num(m.avgFirst), num(m.avgAfter), m.changesCounted, ...m.byFitment.slice(1).map(num)]);
  }

  // 4. TOP 20 VEHICLES — most fitments, then highest total amount
  const ws4 = wb.addWorksheet("TOP 20 VEHICLES");
  const topN = s.top20.reduce((m, v) => Math.max(m, v.fitments), 0);
  header(ws4, [
    "RANK", "BRANCH", "VEHICLE", "VEHICLE MODEL", "MODEL YEAR", "TOTAL FITMENTS", "CHANGES",
    ...Array.from({ length: topN }, (_, i) => `${ordinal(i + 1)} LIFE (KM)`),
    "AVG LIFE AFTER CHANGE (KM)", "SHORTEST (KM)", "LONGEST (KM)", "TOTAL KM COVERED", "TOTAL AMOUNT FROM 2ND FITMENT (Rs.)", "AVG COST / KM (Rs.)", "FIRST BILL DATE", "LAST BILL DATE",
  ]);
  s.top20.forEach((v, i) => {
    const info = vehicles[v.veh];
    const lives = Array.from({ length: topN }, (_, k) => num(v.changes.find((c) => c[E.n] === k + 1)?.[E.life]));
    ws4.addRow([
      i + 1, branches[v.branch], info.no, info.model, info.year, v.fitments, v.fitments - 1, ...lives,
      num(v.avgAfter), num(v.shortest), num(v.longest), v.totalKm, v.totalAmt, num(v.costPerKm), fmtDay(v.firstDay), fmtDay(v.lastDay),
    ]);
  });

  // 5. KM CORRECTIONS — every counted change whose km is not the bill reading as booked
  const ws5 = wb.addWorksheet("KM CORRECTIONS");
  header(ws5, ["Branch", "Vehicle", "Vehicle Model", "MODEL YEAR", "FITMENT", "BILL DATE", "KM ON BILL", "KM USED", "KM SOURCE"]);
  corrected
    .sort((a: Event, b: Event) => vehicles[a[E.veh]].no.localeCompare(vehicles[b[E.veh]].no) || a[E.n] - b[E.n])
    .forEach((e) => {
      const info = vehicles[e[E.veh]];
      ws5.addRow([branches[e[E.branch]], info.no, info.model, info.year, e[E.n], fmtDay(e[E.day]), num(e[E.bill]), num(e[E.km]), LABELS[e[E.label]]]);
    });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
