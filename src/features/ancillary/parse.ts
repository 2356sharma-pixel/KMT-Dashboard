import { type Cell, text } from "@/utils/excel";
import type { Rec, ScorecardData } from "./types";

// Rules reproduce the data built into the user's Ancillary_Vendor_Scorecard.html (ADR-020).
const VENDORS = ["PANJWANI", "SHEKHAWATI", "ARORA", "AMAN"];
const CATEGORIES: Array<[string, RegExp]> = [
  ["STEERING BOX", /^STEERING BOX/],
  ["STEERING PUMP", /^STEERING PUMP/],
  ["FUEL PUMP", /^FUEL PUMP/],
  ["TURBO", /^TURBO/],
  ["INJECTOR", /^NOZZ?LE|^NOZZEL|INJECTOR/],
];
/** issue tags, in the sample's order; a job with none is OTHER */
const TAGS: Array<[string, RegExp]> = [
  ["REPEAT", /REPEAT/],
  ["LEAK", /LEAK/],
  ["LOW AVERAGE", /LOW\s*(AVERAGE|AVG)|\bAVG\b/],
  ["LOW PICKUP", /PICK\s*UP/],
  ["OIL LIFTING", /OIL\s*LIFT|OIL CONSUMPTION|\bHEOC\b/],
  ["NOISE", /NOISE|NOSIE/],
  ["HARD STEERING", /\bHARD\b/],
  ["PRESSURE", /PRESSURE/],
  ["BLACK SMOKE", /SMOKE/],
  ["OIL/DIESEL MIX", /MIX/],
  ["MISSING", /MISSING/],
  ["STARTING", /START/],
  ["SERVICE", /SERVICE|BREAKDOWN/],
];
const SUPERVISOR_ALIASES: Record<string, string> = { ANSUHMAN: "ANSHUMAN" };

const up = (c: Cell) => text(c).toUpperCase();
export const modelFamily = (model: string) => model.replace(/\s*\(\d+\)\s*$/, "").trim();
/** Registration RJ47GA1396 -> fleet vehicle no. 1396RJ47GA (the Vehicle Listing key). */
const fleetNo = (reg: string) => reg.replace(/^([A-Z]{2}\d{2}[A-Z]{1,3})(\d{4})$/, "$2$1");

/** Date cell, or text dd/mm/yyyy, dd.mm.yyyy, dd-mm-yyyy -> yyyy-mm-dd ("" when unreadable). */
export function isoDate(c: Cell): string {
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(text(c));
  if (!m) return "";
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  const d = new Date(Date.UTC(Number(y), Number(m[2]) - 1, Number(m[1])));
  return Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[1]) ? "" : d.toISOString().slice(0, 10);
}

function header(rows: Cell[][]) {
  const at = rows.findIndex((r) => r.some((c) => up(c) === "FLOAT NAME") && r.some((c) => up(c) === "VENDOR"));
  if (at < 0) return null;
  const h = rows[at].map(up);
  const col = (...names: string[]) => h.findIndex((x) => names.some((n) => x === n || x.startsWith(n)));
  return {
    at,
    src: (col("SERIAL NO") >= 0 ? "ANC" : "INJ") as Rec["src"],
    c: {
      sno: col("S.NO"), part: col("FLOAT NAME"), serial: col("SERIAL NO", "NO.OF INJECTOR", "NO. OF INJECTOR"), vendor: col("VENDOR"),
      ind: col("IN DATE", "DATE"), cd: col("COMPLETION DATE"), lt: col("LEAD TIME"), job: col("JOB NO"), veh: col("VEHICLE NO"),
      model: col("MODEL"), year: col("MODEL YEAR"), amt: col("TOTAL AMOUNT"), issue: col("ISSUE"), sup: col("SUPERVISOR"),
    },
  };
}

/**
 * Both sheets of ANCILLARY VENDOR EVALUATION MASTER -> the scorecard page's data.
 * `listing` = Vehicle Listing (fleet no. -> model/year): fills blanks and gives the fleet counts.
 */
export function buildScorecard(
  sheets: Cell[][][],
  listing: Map<string, { model: string; year: string }>,
  listDate: string,
  sources: string[],
): ScorecardData {
  const recs: Rec[] = [];
  const dq: string[] = [];
  let found = 0;
  for (const rows of sheets) {
    const h = header(rows);
    if (!h) continue;
    found++;
    const sheetName = h.src === "ANC" ? "Ancillary" : "Injector";
    for (const need of ["part", "vendor", "ind", "veh", "amt"] as const) {
      if (h.c[need] < 0) throw new Error(`${sheetName} sheet: column for "${need}" not found in the header row.`);
    }
    const g = (r: Cell[], k: keyof typeof h.c) => (h.c[k] >= 0 ? r[h.c[k]] : null);
    for (const r of rows.slice(h.at + 1)) {
      const part = text(g(r, "part"));
      const veh = up(g(r, "veh"));
      if (!part || !veh) continue;
      const sno = Number(text(g(r, "sno"))) || recs.length + 1;
      const vendorRaw = up(g(r, "vendor"));
      const vendor = VENDORS.find((v) => vendorRaw.startsWith(v)) ?? "UNMAPPED";
      const ind = isoDate(g(r, "ind"));
      const cd = isoDate(g(r, "cd"));
      const ltText = text(g(r, "lt"));
      const lt = ltText !== "" && Number.isFinite(Number(ltText)) ? Number(ltText) : ind && cd ? Math.round((Date.parse(cd) - Date.parse(ind)) / 86400000) : null;
      const amtRaw = text(g(r, "amt"));
      const nr = /NOT\s*REPAIR/i.test(amtRaw);
      const amtNum = Number(amtRaw.replace(/,/g, ""));
      const amt = !nr && amtRaw !== "" && Number.isFinite(amtNum) ? amtNum : null;
      const issue = text(g(r, "issue"));
      const tags = TAGS.filter(([, re]) => re.test(issue.toUpperCase())).map(([t]) => t);
      const supRaw = text(g(r, "sup"));
      const sup = SUPERVISOR_ALIASES[supRaw.toUpperCase()] ?? supRaw.toUpperCase();
      const smodel = text(g(r, "model"));
      const syear = text(g(r, "year"));
      const listed = listing.get(fleetNo(veh));
      const model = smodel || listed?.model || "";
      const serialOrCount = text(g(r, "serial"));

      if (nr) dq.push(`${sheetName} S.NO ${sno}: TOTAL AMOUNT = "${amtRaw}" — counted as Not Repaired, no cost.`);
      if (ind && cd && cd < ind) dq.push(`${sheetName} S.NO ${sno}: completion ${cd} precedes in-date ${ind}.`);
      if (!ind) dq.push(`${sheetName} S.NO ${sno}: IN DATE "${text(g(r, "ind"))}" could not be read.`);
      if (!/^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/.test(veh)) dq.push(`${sheetName} S.NO ${sno}: Vehicle No "${veh}" — not a vehicle registration.`);
      if (vendor === "UNMAPPED") dq.push(`${sheetName} S.NO ${sno}: vendor "${vendorRaw}" is not one of ${VENDORS.join(", ")} — left out.`);
      if (amt == null && !nr) dq.push(`${sheetName} S.NO ${sno}: TOTAL AMOUNT "${amtRaw}" could not be read.`);

      recs.push({
        src: h.src,
        sno,
        cat: CATEGORIES.find(([, re]) => re.test(part.toUpperCase()))?.[0] ?? "OTHER",
        part,
        vendor,
        vendorRaw,
        serial: h.src === "ANC" ? serialOrCount.toUpperCase() || null : "",
        inj: h.src === "INJ" ? Number(serialOrCount) || null : null,
        ind,
        cd,
        lt,
        job: text(g(r, "job")),
        veh,
        amt,
        amtRaw,
        issue,
        tags: tags.length ? tags : ["OTHER"],
        sup,
        supRaw,
        nr,
        w1: amt === 1,
        rep: tags.includes("REPEAT"),
        smodel,
        syear,
        mon: ind.slice(0, 7),
        cb: null,
        vmatch: smodel ? "sheet" : listed ? "listing" : "none",
        model,
        mfam: modelFamily(model),
        myear: syear || listed?.year || "",
      });
    }
  }
  if (!found) throw new Error('Ancillary file: no sheet with "FLOAT NAME" and "VENDOR" columns found.');

  const fleet: Record<string, number> = {};
  const fleety: Record<string, number> = {};
  for (const v of listing.values()) {
    const fam = modelFamily(v.model);
    if (fam) fleet[fam] = (fleet[fam] ?? 0) + 1;
    if (v.year) fleety[v.year] = (fleety[v.year] ?? 0) + 1;
  }
  const now = new Date();
  return { recs, dq, fleet, fleety, listDate, gen: now.toISOString().slice(0, 10), updatedAt: now.toISOString(), sources };
}
