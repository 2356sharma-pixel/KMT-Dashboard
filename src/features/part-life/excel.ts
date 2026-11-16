import ExcelJS from "exceljs";
import { LABELS } from "./km";
import { fmtDay, type Summary } from "./stats";
import { E, type Vehicle } from "./types";

const RED = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4C7BE" } } as const;
const r2 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const r0 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x));

function sheet(wb: ExcelJS.Workbook, name: string, header: string[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(header).font = { bold: true };
  header.forEach((h, i) => (ws.getColumn(i + 1).width = Math.max(10, Math.min(28, h.length + 2))));
  return ws;
}

/** The four sheets from the user's KM method document, for one part and the chosen filters. */
export async function partLifeWorkbook(partName: string, s: Summary, vehicles: Vehicle[], filterText: string) {
  const wb = new ExcelJS.Workbook();
  const maxN = s.fitments.length - 1;

  // 1. LIFE BY VEHICLE — one row per vehicle, fitments side by side
  const block = (n: number) => [`${n} BILL DATE`, `${n} KM READING`, `${n} KM SOURCE`, `${n} LIFE`, `${n} RATE`, `${n} CPKM`];
  const ws1 = sheet(wb, "LIFE BY VEHICLE", ["Branch", "Vehicle", "Vehicle Model", "MODEL YEAR", "Spare", ...Array.from({ length: maxN }, (_, i) => block(i + 1)).flat()]);
  for (const v of s.byVehicle) {
    const info = vehicles[v.veh];
    const cells: Array<string | number | null> = [info.branch, info.no, info.model, info.year, partName];
    const red: number[] = []; // Excel columns of lives <= 0
    for (let n = 1; n <= maxN; n++) {
      const e = v.changes.find((c) => c[E.n] === n);
      if (!e) {
        cells.push(null, null, null, null, null, null);
        continue;
      }
      if (e[E.life] != null && e[E.life]! <= 0) red.push(cells.length + 4);
      cells.push(fmtDay(e[E.day]), e[E.km], LABELS[e[E.label]], r0(e[E.life]), e[E.rate], r2(e[E.life]! > 0 ? e[E.rate] / e[E.life]! : null));
    }
    const row = ws1.addRow(cells);
    for (const c of red) row.getCell(c).fill = RED;
  }

  // 2. SUMMARY
  const ws2 = sheet(wb, "SUMMARY", ["FITMENT", "VEHICLES REACHING IT", "AVERAGE LIFE (KM)", "TOTAL KM COVERED", "AVG COST/KM", "SHARE OF FLEET"]);
  for (const f of s.fitments) {
    ws2.addRow([f.fitment === "ALL" ? "ALL CHANGES" : f.fitment, f.vehicles, r0(f.avgLife), r0(f.totalKm), r2(f.costPerKm), r2(f.share * 100) == null ? null : `${r2(f.share * 100)}%`]);
  }
  ws2.addRow([]);
  ws2.addRow([`Part: ${partName}`]);
  ws2.addRow([`Filters: ${filterText}`]);

  // 3. MODEL + YEAR AVERAGE
  const nth = Array.from({ length: Math.max(0, maxN - 1) }, (_, i) => `AVG LIFE AT FITMENT ${i + 2}`);
  const ws3 = sheet(wb, "MODEL + YEAR AVERAGE", ["VEHICLE MODEL", "MODEL YEAR", "VEHICLES", "AVG FIRST LIFE", "AVG LIFE AFTER CHANGE", "CHANGES COUNTED", ...nth]);
  for (const m of s.modelYear) {
    ws3.addRow([m.model, m.year, m.vehicles, r0(m.avgFirst), r0(m.avgAfter), m.changesCounted, ...m.byFitment.slice(1).map(r0)]);
  }

  // 4. TOP 20 VEHICLES
  const maxTop = s.top20.reduce((m, v) => Math.max(m, v.changes.length), 0);
  const ws4 = sheet(wb, "TOP 20 VEHICLES", [
    "Vehicle", "Vehicle Model", "MODEL YEAR", "CHANGES", ...Array.from({ length: maxTop }, (_, i) => `LIFE ${i + 1}`),
    "AVG LIFE AFTER CHANGE", "SHORTEST", "LONGEST", "TOTAL KM", "TOTAL AMOUNT", "AVG COST/KM", "FIRST BILL DATE", "LAST BILL DATE",
  ]);
  for (const v of s.top20) {
    const info = vehicles[v.veh];
    const lives = v.changes.map((c) => r0(c[E.life]));
    ws4.addRow([
      info.no, info.model, info.year, v.changes.length, ...lives, ...new Array(maxTop - lives.length).fill(null),
      r0(v.avgAfter), r0(v.shortest), r0(v.longest), r0(v.totalKm), r2(v.totalAmt), r2(v.costPerKm), fmtDay(v.firstDay), fmtDay(v.lastDay),
    ]);
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
