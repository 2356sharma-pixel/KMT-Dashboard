import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StoredUser } from "@/lib/auth";

// shortcut: local JSON file (ADR-009/023), works on this PC only; move to Supabase Auth before deploying (TASK-501).
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "users.json");

export async function loadUsers(): Promise<StoredUser[]> {
  // Vercel: the accounts file is not in the repo; its contents come from the KMT_USERS environment variable (ADR-043)
  if (process.env.KMT_USERS) return JSON.parse(process.env.KMT_USERS) as StoredUser[];
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as StoredUser[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

export async function saveUsers(users: StoredUser[]) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(users, null, 2));
  await rename(tmp, FILE);
}
