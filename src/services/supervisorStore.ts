import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StoredSupervisorData, SupervisorData } from "@/features/supervisor/types";

// shortcut: local JSON file (ADR-009), works on localhost only; move to Supabase before deploying (TASK-104).
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "supervisor.json");

export async function loadSupervisorData(): Promise<StoredSupervisorData | null> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as StoredSupervisorData;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Replaces the stored data. Written to a temp file first so a failed write never leaves half a file. */
export async function saveSupervisorData(data: SupervisorData, sources: string[]): Promise<StoredSupervisorData> {
  const stored: StoredSupervisorData = { ...data, updatedAt: new Date().toISOString(), sources };
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(stored));
  await rename(tmp, FILE);
  return stored;
}
