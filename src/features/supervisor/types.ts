/** One supervisor's figures for one period, in the shape the dashboard page reads. */
export interface SupervisorRow {
  name: string;
  jobs: number;
  perday: number;
  tat_text: string;
  tat_min: number;
  cost: number;
  orm: number;
  red: number;
  gt3: number;
  pct_text: string;
  pct: number;
  bd: number;
}

/** [supervisor, month index, model, model year, jobsheets, jobsheets above 3 days, total TAT minutes] */
export type VehicleRow = [string, number, string, string, number, number, number];

export interface RegisterCheck {
  /** Supervisor-months where the register's jobsheet count equals the report's. */
  matched: number;
  compared: number;
  registerJobs: number;
  reportJobs: number;
  /** Register jobsheets whose vehicle is missing from the Vehicle Listing. */
  vehiclesMissing: number;
  /** Register jobsheets with no supervisor name. */
  noSupervisor: number;
  /** e.g. "Rakesh Gurjar Mar: register 120, report 121" */
  differences: string[];
}

export interface SupervisorData {
  /** Month labels in order, e.g. ["Jan", …, "Oct"]. */
  months: string[];
  year: number;
  monthly: Record<string, Record<string, SupervisorRow>>;
  combined: Record<string, SupervisorRow>;
  veh: VehicleRow[];
  check: RegisterCheck;
}

export interface StoredSupervisorData extends SupervisorData {
  updatedAt: string;
  sources: string[];
}
