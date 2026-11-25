import { E, type Event, type Vehicle } from "./types";

export interface Filters {
  /** each list: empty or missing = all */
  models?: string[];
  years?: string[];
  vehicles?: string[];
  /** bill day range, inclusive (days since 1970) */
  from?: number;
  to?: number;
}

/** Changes are computed on each truck's full history; filters only choose which changes are counted. */
export function filterEvents(events: Event[], vehicles: Vehicle[], f: Filters): Event[] {
  const set = (xs?: string[]) => (xs?.length ? new Set(xs) : null);
  const models = set(f.models);
  const years = set(f.years);
  const nos = set(f.vehicles);
  return events.filter((e) => {
    const v = vehicles[e[E.veh]];
    return (
      (!models || models.has(v.model)) &&
      (!years || years.has(v.year)) &&
      (!nos || nos.has(v.no)) &&
      (f.from == null || e[E.day] >= f.from) &&
      (f.to == null || e[E.day] <= f.to)
    );
  });
}

// Definitions follow the user's reference workbook (CLUTCH_PLATE_LIFE_VEHICLEWISE 380 DIA.xlsx):
// a life counts only when it is positive and both its km and the previous km are above 0.
const counts = (e: Event) => {
  const life = e[E.life];
  const km = e[E.km];
  return life != null && life > 0 && km != null && km > 0 && km - life >= (e[E.n] === 1 ? 0 : 1);
};
const life = (e: Event) => e[E.life]!;
/** cost per km of one change = rate / life */
export const cpkm = (e: Event) => (counts(e) ? e[E.rate] / life(e) : null);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** AVERAGEIF(CPKM, ">0") */
const meanCpkm = (es: Event[]) => mean(es.map(cpkm).filter((x): x is number => x != null && x > 0));

export interface FitmentRow {
  /** 1, 2, 3 … or "ALL" = all changes, 2nd onwards */
  fitment: number | "ALL";
  /** vehicles with a counted life at this fitment (for ALL: number of counted changes) */
  vehicles: number;
  avgLife: number | null;
  totalKm: number;
  costPerKm: number | null;
  /** vehicles reaching it ÷ all vehicles with this part; null for ALL */
  share: number | null;
}

export interface ModelYearRow {
  model: string;
  year: string;
  vehicles: number;
  avgFirst: number | null;
  avgAfter: number | null;
  changesCounted: number;
  /** average life at fitment n (index n-1) */
  byFitment: Array<number | null>;
}

export interface VehicleRow {
  veh: number;
  /** branch of the first fitment */
  branch: number;
  /** every fitment, in order */
  changes: Event[];
  fitments: number;
  avgAfter: number | null;
  shortest: number | null;
  longest: number | null;
  /** km covered from the 2nd fitment onwards */
  totalKm: number;
  /** sum of the rate of every fitment */
  totalAmt: number;
  costPerKm: number | null;
  firstDay: number;
  lastDay: number;
}

export function summarize(events: Event[], vehicles: Vehicle[]) {
  const ok = events.filter(counts);
  const after = ok.filter((e) => e[E.n] >= 2);
  const first = ok.filter((e) => e[E.n] === 1);
  const vehIds = new Set(events.map((e) => e[E.veh]));
  const maxN = events.reduce((m, e) => Math.max(m, e[E.n]), 0);

  const fitments: FitmentRow[] = [];
  for (let n = 1; n <= maxN; n++) {
    const q = ok.filter((e) => e[E.n] === n);
    const reaching = new Set(q.map((e) => e[E.veh])).size;
    fitments.push({
      fitment: n,
      vehicles: reaching,
      avgLife: mean(q.map(life)),
      totalKm: q.reduce((a, e) => a + life(e), 0),
      costPerKm: meanCpkm(q),
      share: vehIds.size ? reaching / vehIds.size : 0,
    });
  }
  fitments.push({
    fitment: "ALL",
    vehicles: after.length,
    avgLife: mean(after.map(life)),
    totalKm: after.reduce((a, e) => a + life(e), 0),
    costPerKm: meanCpkm(after),
    share: null,
  });

  const groups = new Map<string, Event[]>();
  for (const e of events) {
    const v = vehicles[e[E.veh]];
    const key = `${v.model}\u0001${v.year}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(e);
  }
  const modelYear: ModelYearRow[] = [...groups].map(([key, es]) => {
    const [model, year] = key.split("\u0001");
    const q = es.filter(counts);
    const byFitment: Array<number | null> = [];
    for (let n = 1; n <= maxN; n++) byFitment.push(mean(q.filter((e) => e[E.n] === n).map(life)));
    return {
      model,
      year,
      vehicles: new Set(es.map((e) => e[E.veh])).size,
      avgFirst: mean(q.filter((e) => e[E.n] === 1).map(life)),
      avgAfter: mean(q.filter((e) => e[E.n] >= 2).map(life)),
      changesCounted: q.filter((e) => e[E.n] >= 2).length,
      byFitment,
    };
  });
  modelYear.sort((a, b) => a.model.localeCompare(b.model) || a.year.localeCompare(b.year));

  const perVeh = new Map<number, Event[]>();
  for (const e of events) (perVeh.get(e[E.veh]) ?? perVeh.set(e[E.veh], []).get(e[E.veh])!).push(e);
  const byVehicle: VehicleRow[] = [...perVeh].map(([veh, es]) => {
    es.sort((a, b) => a[E.n] - b[E.n]);
    // 1st fitment = OEM part (user, 2026-11-25): cost and km both from the 2nd fitment. Cost includes changes whose
    // life is 0 or less (km reading wrong on the bill, but the part was bought); their km is in the next good reading.
    const fromSecond = es.filter((e) => e[E.n] >= 2);
    const lives = fromSecond.filter(counts).map(life);
    const totalKm = lives.reduce((a, b) => a + b, 0);
    const totalAmt = fromSecond.reduce((a, e) => a + e[E.rate], 0);
    return {
      veh,
      branch: es[0][E.branch],
      changes: es,
      fitments: es.length,
      avgAfter: mean(lives),
      shortest: lives.length ? Math.min(...lives) : null,
      longest: lives.length ? Math.max(...lives) : null,
      totalKm,
      totalAmt,
      costPerKm: totalKm > 0 ? totalAmt / totalKm : null,
      firstDay: es[0][E.day],
      lastDay: es[es.length - 1][E.day],
    };
  });
  byVehicle.sort((a, b) => vehicles[a.veh].no.localeCompare(vehicles[b.veh].no));
  const top20 = byVehicle
    .slice()
    .sort((a, b) => b.fitments - a.fitments || b.totalAmt - a.totalAmt)
    .slice(0, 20);

  return {
    vehicles: vehIds.size,
    changes: events.length,
    flagged: events.length - ok.length,
    avgFirst: mean(first.map(life)),
    avgAfter: mean(after.map(life)),
    /** average cost per km of the changes, 2nd fitment onwards */
    costPerKm: meanCpkm(after),
    maxN,
    fitments,
    modelYear,
    byVehicle,
    top20,
  };
}

export type Summary = ReturnType<typeof summarize>;

const ORD = ["FIRST", "SECOND", "THIRD", "FOURTH", "FIFTH", "SIXTH", "SEVENTH", "EIGHTH", "NINTH", "TENTH", "ELEVENTH", "TWELFTH"];
/** 1 -> "FIRST", 13 -> "13TH" */
export const ordinal = (n: number) => ORD[n - 1] ?? `${n}TH`;

/** Bill day (days since 1970) as dd-mm-yyyy. */
export const fmtDay = (d: number) => {
  const x = new Date(d * 86400000);
  return `${String(x.getUTCDate()).padStart(2, "0")}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${x.getUTCFullYear()}`;
};

/** yyyy-mm-dd (from a date input) -> bill day. */
export const dayOf = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);
