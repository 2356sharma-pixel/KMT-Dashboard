// The data folders behind each dashboard (ADR-024). Paths are fixed here; nothing from a request ever becomes a path.
export interface Source {
  id: string;
  title: string;
  /** folder inside the project, e.g. PO DATA (DATA_FOLDERS_ROOT can point elsewhere) */
  folder: string;
  /** npm script that rebuilds this dashboard's data from the folder */
  script: string;
  /** data file the import writes, relative to data/ (its date = "dashboard updated") */
  store: string;
  /** what the folder must hold, shown on the page */
  needs: string;
}

export const SOURCES: Source[] = [
  { id: "part-life", title: "Part Life", folder: "Part Life", script: "import:part-life", store: "part-life/index.json", needs: "91158 yearly reports; in FILE: Jobsheet Register, Stock Summary Statement, Vehicle Listing" },
  { id: "ancillary", title: "Ancillary Vendors", folder: "ANCILLARY", script: "import:ancillary", store: "ancillary.json", needs: "Ancillary vendor evaluation master; Vehicle Listing" },
  { id: "part-awaiting", title: "Vehicle Hold for Parts", folder: "Vehicle Hold For Parts", script: "import:part-awaiting", store: "part-awaiting.json", needs: "One PART AWAITING DATA workbook (also feeds the PO Dashboard)" },
  { id: "po", title: "PO Dashboard", folder: "PO DATA", script: "import:po", store: "po.json", needs: "Stock Ledger, PO_Register, R PARTS (Part Awaiting comes from Vehicle Hold For Parts)" },
  { id: "supervisor", title: "Supervisor Performance", folder: "supervisor", script: "import:supervisor", store: "supervisor.json", needs: "master sheet, combined report, Jobsheet Register, Vehicle Listing" },
];

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

/** A safe name for an uploaded workbook: the bare file name, .xlsx only, no path or odd characters. */
export function safeXlsxName(name: string): string | null {
  const base = name.split(/[\\/]/).pop()?.trim() ?? "";
  if (!/\.xlsx$/i.test(base) || base.startsWith(".") || base.startsWith("~$")) return null;
  const clean = base.replace(/[^\p{L}\p{N} .,_()[\]&+-]/gu, "_");
  return clean.length > 2 && clean.length <= 150 ? clean : null;
}
