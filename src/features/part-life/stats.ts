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

// Averages exclude any life <= 0 and any blank km (those changes stay visible, flagged).
const counts = (e: Event) => e[E.life] != null && e[E.life]! > 0;
const life = (e: Event) => e[E.life]!;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const costPerKm = (es: Event[]) => {
  const km = es.reduce((a, e) => a + life(e), 0);
  return km > 0 ? es.reduce((a, e) => a + e[E.amt], 0) / km : null;
};

export interface FitmentRow {
  fitment: number | "ALL";
  vehicles: number;
  avgLife: number | null;
  totalKm: number;
  costPerKm: number | null;
  share: number;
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
  changes: Event[];
  avgAfter: number | null;
  shortest: number | null;
  longest: number | null;
  totalKm: number;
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
    const at = events.filter((e) => e[E.n] === n);
    const q = at.filter(counts);
    const reaching = new Set(at.map((e) => e[E.veh])).size;
    fitments.push({
      fitment: n,
      vehicles: reaching,
      avgLife: mean(q.map(life)),
      totalKm: q.reduce((a, e) => a + life(e), 0),
      costPerKm: costPerKm(q),
      share: vehIds.size ? reaching / vehIds.size : 0,
    });
  }
  fitments.push({
    fitment: "ALL",
    vehicles: vehIds.size,
    avgLife: mean(ok.map(life)),
    totalKm: ok.reduce((a, e) => a + life(e), 0),
    costPerKm: costPerKm(ok),
    share: vehIds.size ? 1 : 0,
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
  modelYear.sort((a, b) => b.vehicles - a.vehicles || a.model.localeCompare(b.model) || a.year.localeCompare(b.year));

  const perVeh = new Map<number, Event[]>();
  for (const e of events) (perVeh.get(e[E.veh]) ?? perVeh.set(e[E.veh], []).get(e[E.veh])!).push(e);
  const byVehicle: VehicleRow[] = [...perVeh].map(([veh, es]) => {
    es.sort((a, b) => a[E.n] - b[E.n]);
    const q = es.filter(counts);
    const lives = q.filter((e) => e[E.n] >= 2).map(life);
    return {
      veh,
      changes: es,
      avgAfter: mean(lives),
      shortest: lives.length ? Math.min(...lives) : null,
      longest: lives.length ? Math.max(...lives) : null,
      totalKm: q.reduce((a, e) => a + life(e), 0),
      totalAmt: es.reduce((a, e) => a + e[E.amt], 0),
      costPerKm: costPerKm(q),
      firstDay: es[0][E.day],
      lastDay: es[es.length - 1][E.day],
    };
  });
  byVehicle.sort((a, b) => b.changes.length - a.changes.length || vehicles[a.veh].no.localeCompare(vehicles[b.veh].no));

  return {
    vehicles: vehIds.size,
    changes: events.length,
    flagged: events.length - ok.length,
    avgFirst: mean(first.map(life)),
    avgAfter: mean(after.map(life)),
    costPerKm: costPerKm(ok),
    fitments,
    modelYear,
    byVehicle,
    top20: byVehicle.slice(0, 20),
  };
}

export type Summary = ReturnType<typeof summarize>;

/** Bill day (days since 1970) as dd-mm-yyyy. */
export const fmtDay = (d: number) => {
  const x = new Date(d * 86400000);
  return `${String(x.getUTCDate()).padStart(2, "0")}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${x.getUTCFullYear()}`;
};

/** yyyy-mm-dd (from a date input) -> bill day. */
export const dayOf = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);
