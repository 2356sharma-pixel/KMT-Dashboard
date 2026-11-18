import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AncillaryData } from "@/features/ancillary/types";

// shortcut: local JSON file (ADR-009), works on localhost only; move to Supabase before deploying (TASK-104).
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "ancillary.json");

export async function loadAncillaryData(): Promise<AncillaryData | null> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as AncillaryData;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Replaces the stored data; written to a temp file first so a failed write never leaves half a file. */
export async function saveAncillaryData(data: AncillaryData) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, FILE);
}
