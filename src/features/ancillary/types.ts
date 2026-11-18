/** One job in the shape the Ancillary Vendor Scorecard page reads (ADR-020). */
export interface Rec {
  src: "ANC" | "INJ";
  sno: number;
  /** TURBO, STEERING BOX, STEERING PUMP, FUEL PUMP, INJECTOR */
  cat: string;
  part: string;
  /** PANJWANI, SHEKHAWATI, ARORA, AMAN, or UNMAPPED */
  vendor: string;
  vendorRaw: string;
  serial: string | null;
  /** number of injectors (injector sheet only) */
  inj: number | null;
  /** in date, completion date: yyyy-mm-dd or "" */
  ind: string;
  cd: string;
  /** lead time as recorded on the sheet (days) */
  lt: number | null;
  job: string;
  veh: string;
  /** null when the amount is "NOT REPAIRED" or unreadable */
  amt: number | null;
  amtRaw: string;
  issue: string;
  tags: string[];
  sup: string;
  supRaw: string;
  /** not repaired */
  nr: boolean;
  /** billed ₹1 (warranty / rework) */
  w1: boolean;
  /** issue says REPEAT */
  rep: boolean;
  smodel: string;
  syear: string;
  /** in-date month yyyy-mm */
  mon: string;
  /** the page rebuilds comebacks itself */
  cb: null;
  vmatch: "sheet" | "listing" | "none";
  model: string;
  /** model without its trailing "(19)" */
  mfam: string;
  myear: string;
}

export interface ScorecardData {
  recs: Rec[];
  /** data-quality notes shown on the page */
  dq: string[];
  /** vehicles in the fleet per model family and per model year (Vehicle Listing) */
  fleet: Record<string, number>;
  fleety: Record<string, number>;
  listDate: string;
  /** date the data was prepared, yyyy-mm-dd */
  gen: string;
  updatedAt: string;
  sources: string[];
}
