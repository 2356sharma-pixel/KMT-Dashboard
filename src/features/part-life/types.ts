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
 * Labour, not parts (user, 2026-11-16, ADR-015). Their km readings still count as odometer evidence.
 * 1. Every line booked as Workshop Maintenance (job work).
 * 2. Any name with a labour word: O/F, Open/Opening & Fitting, Change(d), Labour, Charge(s), Removal / Installation /
 *    Refitment / R and R / Replacement, Repair(ing) (not "Repair Kit"), Overhaul, Fitting, Checking, Setting,
 *    Service / Servicing, General Jobs. Spellings vary in the ERP, so the patterns are loose ("Fittiong", "Removel").
 * A name with a part number (8+ digits) or a store bin code (e.g. A2-06-F5) is always a part.
 */
export const LABOUR_NATURE = "Workshop Maintenance";

const LABOUR_WORDS = new RegExp(
  [
    String.raw`(^|[^A-Z0-9])O\s*\/\s*F([^A-Z0-9]|$)`, // O/F
    String.raw`OPEN[A-Z]*\s*(&|AND|\/)?\s*FIT`, // Open & Fitting, Opening/Fitting
    String.raw`\bCHANGED?\b`, // not "Changer"
    String.raw`LABOU?R`,
    String.raw`\bCHARGES?\b`,
    String.raw`REMOV|INSTAL|RE-?\s*FIT|\bR\s*(AND|&)\s*R\b|REPLACEMENT`,
    String.raw`REPAIR(?!\s*KIT)|OVERHAUL`,
    String.raw`FITT?I`,
    String.raw`\bCHECK(ING)?\b|\bSETTING\b|SERVIC|GENERAL\s*JOB`,
    String.raw`ACC?ID[EA]NT`, // accident repair / accident vehicle repair (any spelling)
  ].join("|"),
  "i",
);
const STORE_ITEM = /\d{8,}|\b[A-Z]\d-\d{2}-[A-Z]/i;

export const isLabour = (spare: string) => LABOUR_WORDS.test(spare) && !STORE_ITEM.test(spare);
