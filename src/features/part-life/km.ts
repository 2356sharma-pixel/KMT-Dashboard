// Port of the user's agreed method, ../Part Life/km_reading.py (ADR-011). Do not re-derive it.
// Rules settled there: exact fractional day gaps; the 365-day window counts back from the truck's own
// latest good reading; worst conflicter = most conflicts, tie -> largest total mismatch; several good
// readings on the bill's own day -> nearest in time, tie -> higher km; the rising-order clamp applies to
// filled/corrected values only; full precision, round half up at the last step only.

export const MAX_KMPD = 800;
export const SLACK = 300;
export const BACK_TOL = 5;
export const DEFAULT_KMPD = 450;
export const RECENT_DAYS = 365;

export const LABELS = ["BILL", "SAME-DAY", "ESTIMATED", "CORRECTED", "NO BASIS"] as const;
export type Label = (typeof LABELS)[number];

/** Date -> days since 1970 at whole-second precision (pandas datetime64[s]). */
export const dayNumber = (d: Date) => Math.floor(d.getTime() / 1000) / 86400;

const roundHalfUp = (x: number) => Math.floor(x + 0.5);

/** First index with a[i] >= x in an ascending array. */
function firstAtLeast(a: number[], x: number) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** First index with a[i] > x in an ascending array. */
function firstAbove(a: number[], x: number) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Stable ascending order of indices by t (numpy mergesort). */
const stableOrder = (t: number[]) => t.map((_, i) => i).sort((a, b) => t[a] - t[b] || a - b);

/**
 * Which pool readings survive the odometer check (km_reading.reject_bad_readings).
 * Identical (t, km) readings never conflict with each other, so they are merged and always removed
 * together; conflict counts are updated after each removal instead of rebuilding the matrix.
 */
export function rejectBadReadings(t: number[], k: number[]): boolean[] {
  const n = t.length;
  if (n < 2) return new Array(n).fill(true);
  const order = stableOrder(t);

  type Group = { t: number; k: number; m: number; last: number; members: number[] };
  const byKey = new Map<string, Group>();
  order.forEach((i, pos) => {
    const key = `${t[i]}|${k[i]}`;
    let g = byKey.get(key);
    if (!g) byKey.set(key, (g = { t: t[i], k: k[i], m: 0, last: pos, members: [] }));
    g.m++;
    g.last = pos;
    g.members.push(i);
  });

  const G = [...byKey.values()]; // insertion order = first sorted position
  const cnt = new Float64Array(G.length);
  const mis = new Float64Array(G.length);
  const adj: Array<Array<[number, number]>> = G.map(() => []);
  for (let a = 0; a < G.length; a++) {
    for (let b = a + 1; b < G.length; b++) {
      const dt = G[b].t - G[a].t;
      const dk = G[b].k - G[a].k;
      const limit = MAX_KMPD * Math.max(dt, 0) + SLACK;
      let mag: number;
      if (dk < -BACK_TOL) mag = -dk; // odometer went backwards
      else if (dk > limit) mag = dk - limit; // impossible running
      else continue;
      cnt[a] += G[b].m;
      cnt[b] += G[a].m;
      mis[a] += mag * G[b].m;
      mis[b] += mag * G[a].m;
      adj[a].push([b, mag]);
      adj[b].push([a, mag]);
    }
  }

  const alive = new Array(G.length).fill(true);
  let left = n;
  while (left >= 2) {
    let w = -1;
    for (let g = 0; g < G.length; g++) {
      if (!alive[g]) continue;
      if (w < 0 || cnt[g] > cnt[w] || (cnt[g] === cnt[w] && (mis[g] > mis[w] || (mis[g] === mis[w] && G[g].last > G[w].last)))) w = g;
    }
    if (w < 0 || cnt[w] === 0) break;
    alive[w] = false;
    left -= G[w].m;
    for (const [h, mag] of adj[w]) {
      if (!alive[h]) continue;
      cnt[h] -= G[w].m;
      mis[h] -= mag * G[w].m;
    }
  }

  const keep = new Array<boolean>(n).fill(true);
  G.forEach((g, gi) => {
    if (!alive[gi]) for (const i of g.members) keep[i] = false;
  });
  return keep;
}

/** km/day: last 365 days of the truck's own good readings, else lifetime, else 450 (gt sorted). */
export function truckRate(gt: number[], gk: number[]): number {
  const n = gt.length;
  if (n > 1) {
    const from = gt[n - 1] - RECENT_DAYS;
    const s = gt.findIndex((x) => x >= from);
    if (n - s > 1 && gt[n - 1] > gt[s]) {
      const r = (gk[n - 1] - gk[s]) / (gt[n - 1] - gt[s]);
      if (Number.isFinite(r) && r > 0) return r;
    }
    if (gt[n - 1] > gt[0]) {
      const r = (gk[n - 1] - gk[0]) / (gt[n - 1] - gt[0]);
      if (Number.isFinite(r) && r > 0) return r;
    }
  }
  return DEFAULT_KMPD;
}

export interface KmLine {
  /** dayNumber of the bill date */
  t: number;
  /** KM on the bill; NaN when blank */
  bill: number;
}

/**
 * KM used and its label for every line of ONE truck (km_reading.build_km).
 * `lines` must be in bill-date order; `jobs` are that truck's Jobsheet Register readings (km > 0).
 */
export function buildKm(lines: KmLine[], jobs: Array<{ t: number; k: number }>): { km: number[]; label: Label[] } {
  const km = new Array<number>(lines.length).fill(NaN);
  const label = new Array<Label>(lines.length).fill("NO BASIS");

  // step 1 - pool: this truck's bill readings (> 0), then its jobsheet readings
  const okIdx: number[] = [];
  lines.forEach((l, i) => {
    if (Number.isFinite(l.bill) && l.bill > 0) okIdx.push(i);
  });
  const T = [...okIdx.map((i) => lines[i].t), ...jobs.map((j) => j.t)];
  const K = [...okIdx.map((i) => lines[i].bill), ...jobs.map((j) => j.k)];
  if (K.length === 0) return { km, label };

  // step 2 - reject
  const keep = rejectBadReadings(T, K);
  const survivors = T.map((_, i) => i).filter((i) => keep[i]);
  const so = stableOrder(survivors.map((i) => T[i]));
  const gt = so.map((p) => T[survivors[p]]);
  const gk = so.map((p) => K[survivors[p]]);
  const R = truckRate(gt, gk);
  const keptLine = new Array<boolean>(lines.length).fill(false);
  okIdx.forEach((i, p) => (keptLine[i] = keep[p]));

  // step 3 - pick
  let lastFilled: number | null = null;
  lines.forEach((l, pos) => {
    const b = l.bill;
    const tt = l.t;
    const had = Number.isFinite(b) && b > 0;
    if (had && keptLine[pos]) {
      km[pos] = b;
      label[pos] = "BILL";
      lastFilled = b;
      return;
    }

    let val: number;
    let sameDay = false;
    const day = Math.floor(tt);
    let best = -1;
    for (let j = firstAtLeast(gt, day); j < gt.length && gt[j] < day + 1; j++) {
      const d = Math.abs(gt[j] - tt);
      const bd = best < 0 ? Infinity : Math.abs(gt[best] - tt);
      if (best < 0 || d < bd || (d === bd && gk[j] > gk[best])) best = j;
    }
    if (best >= 0) {
      val = gk[best];
      sameDay = true;
    } else {
      const a = firstAtLeast(gt, tt) - 1; // last reading before the bill
      const z0 = firstAbove(gt, tt); // first reading after it
      const z = z0 < gt.length ? z0 : -1;
      if (a >= 0 && z >= 0) {
        const span = gt[z] - gt[a];
        val = span > 0 ? gk[a] + (gk[z] - gk[a]) * ((tt - gt[a]) / span) : gk[a];
      } else if (a >= 0) {
        val = gk[a] + R * (tt - gt[a]);
      } else if (z >= 0) {
        val = Math.max(gk[z] - R * (gt[z] - tt), 0);
      } else {
        return; // NO BASIS: no good reading left
      }
    }

    val = roundHalfUp(val);
    if (lastFilled !== null && val < lastFilled) val = lastFilled; // clamp filled values only
    km[pos] = val;
    label[pos] = had ? "CORRECTED" : sameDay ? "SAME-DAY" : "ESTIMATED";
    lastFilled = val;
  });
  return { km, label };
}

export interface LifeLine {
  /** bill date as dayNumber */
  t: number;
  km: number;
  /** KM on the bill (to prefer lines with a real reading on a double entry) */
  bill: number;
  rate: number;
  /** Bill No, e.g. "JS/GID/GID/2024-2025/25429" (jobsheet issue) or "GDS-25-26/08779" (manual issue) */
  billNo?: string;
}

/** A double entry = the same part issued manually (GDS / GGS bill) and through a jobsheet (JS bill) within this many days. */
export const DOUBLE_ENTRY_DAYS = 2;
export const isManual = (b?: string) => /^G[DG]S-/i.test(b ?? ""); // GDS (Gidhani) and GGS (Gurgaon) manual issue
export const isJobsheet = (b?: string) => /^JS\//i.test(b ?? "");

export interface Change {
  /** index into the input lines */
  line: number;
  n: number;
  /** NaN when not computable */
  life: number;
  days: number;
  costPerKm: number;
}

/**
 * Changes of ONE part on ONE truck (km_reading.part_life, double-entry rule from the user 2026-11-16, ADR-017):
 * a GDS / GGS (manual issue) line and a JS (jobsheet issue) line on the same day or up to 2 days apart are one change;
 * of the pair, the line with a real km reading wins, then the higher rate. Every other line is its own change.
 * Returns the counted changes in date order.
 */
export function partLife(lines: LifeLine[]): Change[] {
  const ok = (l: LifeLine) => (Number.isFinite(l.bill) && l.bill > 0 ? 1 : 0);
  const order = lines.map((_, i) => i).sort((a, b) => lines[a].t - lines[b].t || a - b);
  const paired = new Set<number>();
  const dropped = new Set<number>();
  for (const g of order) {
    if (!isManual(lines[g].billNo)) continue;
    let best = -1;
    for (const j of order) {
      if (paired.has(j) || !isJobsheet(lines[j].billNo)) continue;
      if (Math.abs(Math.floor(lines[j].t) - Math.floor(lines[g].t)) > DOUBLE_ENTRY_DAYS) continue;
      if (best < 0 || Math.abs(lines[j].t - lines[g].t) < Math.abs(lines[best].t - lines[g].t)) best = j;
    }
    if (best < 0) continue;
    paired.add(g);
    paired.add(best);
    const [A, B] = [lines[g], lines[best]];
    const keepG = ok(A) - ok(B) || A.rate - B.rate || B.t - A.t; // > 0: keep the GDS line
    dropped.add(keepG > 0 ? best : g);
  }
  const firsts = order.filter((i) => !dropped.has(i));

  const out: Change[] = [];
  let prevKm = NaN;
  let prevDay = NaN;
  firsts.forEach((i, idx) => {
    const n = idx + 1;
    const l = lines[i];
    let life = NaN;
    let days = NaN;
    if (n === 1) life = l.km;
    else if (Number.isFinite(l.km) && Number.isFinite(prevKm)) {
      life = l.km - prevKm;
      days = Math.floor(l.t) - prevDay;
    }
    out.push({ line: i, n, life, days, costPerKm: life > 0 ? l.rate / life : NaN });
    prevKm = l.km;
    prevDay = Math.floor(l.t);
  });
  return out;
}
