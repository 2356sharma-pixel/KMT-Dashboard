import type { Label } from "./km";

/** One counted change: [vehicle id, bill day, change no, km used, label id, life, days run, rate, amount, km on bill, branch id]. NaN is stored as null. */
export type Event = [number, number, number, number | null, number, number | null, number | null, number, number, number | null, number];
export const E = { veh: 0, day: 1, n: 2, km: 3, label: 4, life: 5, days: 6, rate: 7, amt: 8, bill: 9, branch: 10 } as const;

export interface Vehicle {
  no: string;
  model: string;
  year: string;
  branch: string;
}

export interface PartSummary {
  id: number;
  name: string;
  /** Long digit runs found in the name, e.g. "272425200267". */
  partNo: string;
  lines: number;
  vehicles: number;
  changes: number;
  avgFirst: number | null;
  avgAfter: number | null;
  costPerKm: number | null;
}

export interface PartLifeIndex {
  updatedAt: string;
  sources: string[];
  from: string;
  to: string;
  labels: Label[];
  kmSplit: Record<Label, number>;
  /** branch names; Event[E.branch] indexes this */
  branches: string[];
  vehicles: Vehicle[];
  parts: PartSummary[];
  /** The four agreed cases from km_reading.py, as computed by this import. */
  agreedTests: Array<{ vehicle: string; when: string; wantKm: number; wantLabel: Label; gotKm: number | null; gotLabel: Label | null }>;
}

export interface PartFile {
  id: number;
  name: string;
  events: Event[];
}

/**
 * Labour lines, not parts (user, 2026-11-16): "O/F" = opening and fitting, "Open & Fitting" / "Opening/Fitting",
 * and "Change" as a whole word (so "GEAR CHANGER FINGER" stays a part). "FIT" also catches typos like "Fittiong".
 * Their km readings still count as odometer evidence; they are just not listed as parts.
 */
export const isLabour = (spare: string) =>
  /(^|[^A-Z0-9])O\s*\/\s*F([^A-Z0-9]|$)|OPEN[A-Z]*\s*(&|AND|\/)?\s*FIT|\bCHANGED?\b/i.test(spare);
