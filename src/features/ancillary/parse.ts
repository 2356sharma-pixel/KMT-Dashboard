import { type Cell, text } from "@/utils/excel";
import { type AncillaryData, type Job, type JobKind, PLACEHOLDER_MAX, REPEAT_DAYS } from "./types";

/** Issue keywords for the issues chart; one job can have several. */
const ISSUE_WORDS: Array<[string, RegExp]> = [
  ["LOW PICKUP", /PICK\s*UP/],
  ["LOW AVERAGE", /\bAVG\b|AVERAGE/],
  ["LEAK", /LEAK/],
  ["OIL LIFTING", /OIL LIFT/],
  ["NOISE", /NOISE|ABNORMAL/],
  ["HARD STEERING", /\bHARD\b/],
  ["BLACK SMOKE", /SMOKE/],
  ["MISSING", /MISS/],
  ["LOW PRESSURE", /PRESSURE/],
  ["OIL MIX IN DIESEL", /MIX/],
  ["SERVICE", /SERVICE/],
  ["REPEAT", /REPEAT/],
];

const SUPERVISOR_ALIASES: Record<string, string> = { ANSUHMAN: "ANSHUMAN", "SURESH JI": "SURESH" };

const up = (c: Cell) => text(c).toUpperCase();

/** Date cell, or text dd/mm/yyyy, dd.mm.yyyy, dd-mm-yyyy -> yyyy-mm-dd ("" when unreadable). */
export function isoDate(c: Cell): string {
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(text(c));
  if (!m) return "";
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  const d = new Date(Date.UTC(Number(y), Number(m[2]) - 1, Number(m[1])));
  return Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[1]) ? "" : d.toISOString().slice(0, 10);
}

const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Registration RJ47GA1396 -> fleet vehicle no. 1396RJ47GA (the Vehicle Listing key). */
export const fleetNo = (reg: string) => reg.replace(/^([A-Z]{2}\d{2}[A-Z]{1,3})(\d{4})$/, "$2$1");

function headerIndex(rows: Cell[][]) {
  const at = rows.findIndex((r) => r.some((c) => up(c) === "FLOAT NAME") && r.some((c) => up(c) === "VENDOR"));
  if (at < 0) return null;
  const h = rows[at].map(up);
  const col = (...names: string[]) => h.findIndex((x) => names.some((n) => x === n || x.startsWith(n)));
  return {
    at,
    kind: (col("SERIAL NO") >= 0 ? "ITEM" : "INJECTOR") as JobKind,
    c: {
      item: col("FLOAT NAME"), serial: col("SERIAL NO", "NO.OF INJECTOR", "NO. OF INJECTOR"), vendor: col("VENDOR"),
      inDate: col("IN DATE"), done: col("COMPLETION DATE"), lead: col("LEAD TIME"), jobNo: col("JOB NO"),
      vehicle: col("VEHICLE NO"), model: col("MODEL"), year: col("MODEL YEAR"), amount: col("TOTAL AMOUNT"),
      issue: col("ISSUE"), supervisor: col("SUPERVISOR"),
    },
  };
}

/**
 * Both sheets of ANCILLARY VENDOR EVALUATION MASTER: ancillary items (with serial no.) and injectors.
 * `listing` (Vehicle Listing: fleet no. -> model/year) fills a blank model or year.
 */
export function parseAncillary(sheets: Cell[][][], listing: Map<string, { model: string; year: string }>, sources: string[]): AncillaryData {
  const jobs: Job[] = [];
  const check = { unreadableInDate: 0, unreadableDoneDate: 0, placeholderAmounts: 0 };
  let found = 0;
  for (const rows of sheets) {
    const h = headerIndex(rows);
    if (!h) continue;
    found++;
    for (const missing of ["item", "vendor", "inDate", "vehicle", "amount"] as const) {
      if (h.c[missing] < 0) throw new Error(`Ancillary sheet ${found}: column for "${missing}" not found in the header row.`);
    }
    const g = (r: Cell[], k: keyof typeof h.c) => (h.c[k] >= 0 ? r[h.c[k]] : null);
    for (const r of rows.slice(h.at + 1)) {
      const item = text(g(r, "item"));
      const vehicle = up(g(r, "vehicle"));
      if (!item || !vehicle) continue;
      const inDate = isoDate(g(r, "inDate"));
      const doneDate = isoDate(g(r, "done"));
      if (!inDate) check.unreadableInDate++;
      if (!doneDate) check.unreadableDoneDate++;
      const sheetLead = Number(text(g(r, "lead")));
      const amount = Number(text(g(r, "amount")).replace(/,/g, "")) || 0;
      if (amount <= PLACEHOLDER_MAX) check.placeholderAmounts++;
      const issue = up(g(r, "issue"));
      const listed = listing.get(fleetNo(vehicle));
      const sup = up(g(r, "supervisor"));
      jobs.push({
        kind: h.kind,
        item: item.replace(/\s+/g, " "),
        serial: up(g(r, "serial")),
        vendor: up(g(r, "vendor")),
        inDate,
        doneDate,
        // completion before the in date is a typing error in the sheet: no lead time then
        leadDays: inDate && doneDate ? (dayDiff(inDate, doneDate) >= 0 ? dayDiff(inDate, doneDate) : null) : Number.isFinite(sheetLead) && text(g(r, "lead")) ? sheetLead : null,
        jobNo: text(g(r, "jobNo")),
        vehicle,
        model: text(g(r, "model")) || listed?.model || "",
        year: text(g(r, "year")) || listed?.year || "",
        amount,
        costCounted: amount > PLACEHOLDER_MAX,
        issue,
        issues: ISSUE_WORDS.filter(([, re]) => re.test(issue)).map(([w]) => w),
        supervisor: SUPERVISOR_ALIASES[sup] ?? sup,
        repeat: null,
        repeatedBy: null,
      });
    }
  }
  if (!found) throw new Error('Ancillary file: no sheet with "FLOAT NAME" and "VENDOR" columns found.');
  canonicalVendors(jobs);
  markRepeats(jobs);
  return { updatedAt: new Date().toISOString(), sources, jobs, check };
}

/**
 * Short vendor names (injector sheet: "PANJWANI") take the full name used most for that first word
 * ("PANJWANI DIESELS - JAIPUR"). A name with "(NEW)" is its own vendor.
 */
function canonicalVendors(jobs: Job[]) {
  const first = (v: string) => v.split(/[\s,-]+/)[0];
  const counts = new Map<string, Map<string, number>>();
  for (const j of jobs) {
    if (!/\s/.test(j.vendor) || /\(NEW\)/.test(j.vendor)) continue;
    const m = counts.get(first(j.vendor)) ?? counts.set(first(j.vendor), new Map()).get(first(j.vendor))!;
    m.set(j.vendor, (m.get(j.vendor) ?? 0) + 1);
  }
  for (const j of jobs) {
    if (/\s/.test(j.vendor)) continue;
    const best = [...(counts.get(first(j.vendor))?.entries() ?? [])].sort((a, b) => b[1] - a[1])[0];
    if (best) j.vendor = best[0];
  }
}

/**
 * A job repeats an earlier one when the same unit (serial no.; for injectors the vehicle) came in again
 * within REPEAT_DAYS of the earlier job's completion, or when its issue says "REPEAT" (ADR-019).
 */
function markRepeats(jobs: Job[]) {
  const unit = (j: Job) => (j.kind === "ITEM" && j.serial ? `S|${j.serial}` : `V|${j.kind}|${j.vehicle}`);
  const order = jobs.map((_, i) => i).sort((a, b) => (jobs[a].inDate || "9").localeCompare(jobs[b].inDate || "9") || a - b);
  const last = new Map<string, number>();
  for (const i of order) {
    const j = jobs[i];
    const prev = last.get(unit(j));
    if (prev !== undefined && j.inDate) {
      const p = jobs[prev];
      const days = dayDiff(p.doneDate || p.inDate, j.inDate);
      if (days <= REPEAT_DAYS || j.issues.includes("REPEAT")) {
        j.repeat = { of: prev, days };
        p.repeatedBy = i;
      }
    } else if (j.issues.includes("REPEAT")) {
      j.repeat = { of: -1, days: null }; // marked repeat, earlier job not in the file
    }
    last.set(unit(j), i);
  }
}
