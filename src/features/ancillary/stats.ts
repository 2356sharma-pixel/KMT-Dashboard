import type { Job, JobKind } from "./types";

export interface AncFilters {
  kind: JobKind | "ALL";
  /** each list: empty = all */
  items: string[];
  vendors: string[];
  supervisors: string[];
  models: string[];
  years: string[];
  vehicles: string[];
  /** in-date range, yyyy-mm-dd, inclusive */
  from: string;
  to: string;
}

/** Indices into `jobs` of the jobs that pass the filters (repeat links stay valid across the whole file). */
export function filterJobs(jobs: Job[], f: AncFilters): number[] {
  const set = (xs: string[]) => (xs.length ? new Set(xs) : null);
  const [items, vendors, sups, models, years, vehicles] = [f.items, f.vendors, f.supervisors, f.models, f.years, f.vehicles].map(set);
  const out: number[] = [];
  jobs.forEach((j, i) => {
    if (f.kind !== "ALL" && j.kind !== f.kind) return;
    if ((items && !items.has(j.item)) || (vendors && !vendors.has(j.vendor)) || (sups && !sups.has(j.supervisor))) return;
    if ((models && !models.has(j.model)) || (years && !years.has(j.year)) || (vehicles && !vehicles.has(j.vehicle))) return;
    if ((f.from && j.inDate < f.from) || (f.to && j.inDate > f.to)) return;
    out.push(i);
  });
  return out;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const avgCost = (js: Job[]) => mean(js.filter((j) => j.costCounted).map((j) => j.amount));
const avgLead = (js: Job[]) => mean(js.map((j) => j.leadDays).filter((d): d is number => d != null));

function groupBy<K>(js: Job[], key: (j: Job) => K) {
  const m = new Map<K, Job[]>();
  for (const j of js) (m.get(key(j)) ?? m.set(key(j), []).get(key(j))!).push(j);
  return m;
}

export function summarize(all: Job[], idx: number[]) {
  const js = idx.map((i) => all[i]);
  const repeats = js.filter((j) => j.repeat);

  // a job that came back counts against the vendor who did it (ADR-019)
  const vendors = [...groupBy(js, (j) => j.vendor)].map(([vendor, vj]) => {
    const cameBack = vj.filter((j) => j.repeatedBy != null).length;
    return {
      vendor,
      jobs: vj.length,
      share: vj.length / js.length,
      total: vj.reduce((a, j) => a + j.amount, 0),
      avgCost: avgCost(vj),
      avgLead: avgLead(vj),
      cameBack,
      cameBackPct: cameBack / vj.length,
    };
  });
  vendors.sort((a, b) => b.jobs - a.jobs);

  const vendorNames = vendors.map((v) => v.vendor);
  const itemVendor = [...groupBy(js, (j) => j.item)]
    .map(([item, ij]) => {
      const byV = groupBy(ij, (j) => j.vendor);
      return {
        item,
        jobs: ij.length,
        cells: vendorNames.map((v) => {
          const c = byV.get(v) ?? [];
          return c.length ? { jobs: c.length, avgCost: avgCost(c), avgLead: avgLead(c) } : null;
        }),
      };
    })
    .sort((a, b) => b.jobs - a.jobs);

  const issueCount = new Map<string, number>();
  for (const j of js) for (const w of j.issues.length ? j.issues : ["OTHER"]) issueCount.set(w, (issueCount.get(w) ?? 0) + 1);
  const issues = [...issueCount].map(([issue, jobs]) => ({ issue, jobs })).sort((a, b) => b.jobs - a.jobs);

  const months = [...groupBy(js.filter((j) => j.inDate), (j) => j.inDate.slice(0, 7))]
    .map(([month, mj]) => ({ month, jobs: mj.length, amount: mj.reduce((a, j) => a + j.amount, 0) }))
    .sort((a, b) => a.month.localeCompare(b.month));

  return {
    jobs: js.length,
    total: js.reduce((a, j) => a + j.amount, 0),
    avgCost: avgCost(js),
    avgLead: avgLead(js),
    repeats: repeats.length,
    repeatPct: js.length ? repeats.length / js.length : 0,
    vendors,
    vendorNames,
    itemVendor,
    issues,
    months,
    /** filtered jobs that are repeats, newest first, with the index of the job they repeat */
    repeatList: idx.filter((i) => all[i].repeat).sort((a, b) => all[b].inDate.localeCompare(all[a].inDate)),
  };
}

export type AncSummary = ReturnType<typeof summarize>;

/** yyyy-mm-dd -> dd-mm-yyyy */
export const dmy = (iso: string) => (iso ? iso.split("-").reverse().join("-") : "–");
/** yyyy-mm -> "Jun 2026" */
export const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
