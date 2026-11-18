export type JobKind = "ITEM" | "INJECTOR";

/** Jobs within this many days of the previous job on the same unit are repeats (ADR-019). */
export const REPEAT_DAYS = 90;
/** Amounts up to this are placeholders: the job counts, the amount stays out of cost averages. */
export const PLACEHOLDER_MAX = 10;

/** One outside repair job of an ancillary unit (turbo, steering box, fuel pump…) or of injectors. */
export interface Job {
  kind: JobKind;
  item: string;
  /** serial no. of the unit; for injectors the number of injectors, e.g. "6" */
  serial: string;
  vendor: string;
  /** yyyy-mm-dd, or "" when the sheet's date can't be read */
  inDate: string;
  doneDate: string;
  /** completion − in date, in days (the sheet's own value when a date is missing) */
  leadDays: number | null;
  jobNo: string;
  vehicle: string;
  model: string;
  year: string;
  amount: number;
  /** false for ₹1–10 placeholders: the job counts, its amount stays out of cost averages */
  costCounted: boolean;
  issue: string;
  /** issue keywords, e.g. ["LOW PICKUP", "LEAK"] */
  issues: string[];
  supervisor: string;
  /** set when this job repeats an earlier one (ADR-019) */
  repeat: { of: number; days: number | null } | null;
  /** this job's earlier job was repeated by job `repeatedBy` (counts against this job's vendor) */
  repeatedBy: number | null;
}

export interface AncillaryData {
  updatedAt: string;
  sources: string[];
  jobs: Job[];
  /** rows whose in date could not be read, amounts treated as placeholders, etc. */
  check: { unreadableInDate: number; unreadableDoneDate: number; placeholderAmounts: number };
}
