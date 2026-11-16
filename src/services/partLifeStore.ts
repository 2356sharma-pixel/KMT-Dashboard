import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PartFile, PartLifeIndex } from "@/features/part-life/types";

// shortcut: local JSON files (ADR-009), works on localhost only; move to Supabase before deploying (TASK-104).
const ROOT = path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "part-life");

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export const loadPartLifeIndex = () => readJson<PartLifeIndex>(path.join(ROOT, "index.json"));

export function loadPart(id: number) {
  if (!Number.isInteger(id) || id < 0) return Promise.resolve(null);
  return readJson<PartFile>(path.join(ROOT, "parts", `${id}.json`));
}

/** Replaces the whole store. Built in a side folder and swapped in, so a failed import leaves the old data. */
export async function savePartLife(index: PartLifeIndex, parts: PartFile[]) {
  const tmp = `${ROOT}.new`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(path.join(tmp, "parts"), { recursive: true });
  for (const p of parts) await writeFile(path.join(tmp, "parts", `${p.id}.json`), JSON.stringify(p));
  await writeFile(path.join(tmp, "index.json"), JSON.stringify(index));
  await rm(ROOT, { recursive: true, force: true });
  await rename(tmp, ROOT);
}
