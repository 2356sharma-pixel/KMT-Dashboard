import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { MAX_UPLOAD_BYTES, safeXlsxName, type Source } from "@/features/update/sources";

// shortcut: works while the server runs on the PC that holds the data folders; online hosting needs uploads stored in Supabase (ADR-024).
const ROOT = process.env.DATA_FOLDERS_ROOT ?? process.cwd();
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const HISTORY = path.join(DATA_DIR, "update-history.json");
const BACKUP = "_old";

// turbopackIgnore: the folders are read at run time on a PC; tracing them would bundle every workbook into the server
export const folderOf = (s: Source) => path.join(/*turbopackIgnore: true*/ ROOT, s.folder);

export interface FileInfo {
  rel: string; // e.g. "FILE/Vehicle Listing [4206].xlsx"
  size: number;
  modified: string;
}

/** The workbooks in a source folder and one level of subfolders (skips backups and Excel lock files). */
export async function listFiles(s: Source): Promise<FileInfo[]> {
  const root = folderOf(s);
  const out: FileInfo[] = [];
  const walk = async (dir: string, depth: number) => {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (e.name.startsWith("~$") || e.name === BACKUP) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory() && depth === 0) await walk(full, 1);
      else if (e.isFile() && /\.xlsx$/i.test(e.name)) {
        const st = await stat(full);
        out.push({ rel: path.relative(root, full).split(path.sep).join("/"), size: st.size, modified: st.mtime.toISOString() });
      }
    }
  };
  await walk(root, 0);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** When this dashboard's data was last built (the import's output file). */
// turbopackIgnore: runtime paths on the office PC; without it the build would trace (and bundle) the whole project
export const builtAt = async (s: Source) => (await stat(path.join(/*turbopackIgnore: true*/ DATA_DIR, s.store)).catch(() => null))?.mtime.toISOString() ?? null;

/**
 * Saves an uploaded workbook into the source folder. With `replace` (a file listed for this folder), that file moves to
 * `_old/` first, so nothing is ever deleted; without it the file is added to the folder itself.
 */
export async function saveUpload(s: Source, file: File, replace: string | null) {
  const name = safeXlsxName(file.name);
  if (!name) throw new UserError("Only Excel .xlsx files can be uploaded.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UserError(`The file is larger than ${MAX_UPLOAD_BYTES / 1048576} MB.`);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new UserError("This is not a real Excel workbook (.xlsx).");

  const root = folderOf(s);
  let old: string | null = null;
  if (replace) {
    const target = (await listFiles(s)).find((f) => f.rel === replace);
    if (!target) throw new UserError("The file to replace is no longer in the folder. Refresh the page.");
    old = path.join(/*turbopackIgnore: true*/ root, ...target.rel.split("/"));
  }
  const dest = path.join(old ? path.dirname(old) : root, name);
  // never overwrite a file that is not the one being replaced
  if (dest.toLowerCase() !== old?.toLowerCase() && (await stat(dest).catch(() => null))) throw new UserError(`${name} is already in the folder. Use Replace on that file instead.`);

  // new file first under a temporary name, then swap, so the folder always holds a complete workbook
  const tmp = `${dest}.${process.pid}.uploading`;
  await writeFile(tmp, bytes);
  let backup: string | null = null;
  try {
    if (old) {
      await mkdir(path.join(path.dirname(old), BACKUP), { recursive: true });
      backup = await freeName(path.join(path.dirname(old), BACKUP), `${new Date().toISOString().slice(0, 23).replace(/[:T.]/g, "-")} ${path.basename(old)}`);
      await moveRetrying(old, backup);
    }
    await moveRetrying(tmp, dest);
  } catch (e) {
    if (backup && old && !(await stat(/*turbopackIgnore: true*/ old).catch(() => null))) await rename(backup, old).catch(() => {}); // put the old file back
    await unlink(tmp).catch(() => {});
    if (isLocked(e)) throw new UserError(`${path.basename(old ?? dest)} is open in Excel or another program. Close it and upload again.`);
    throw e;
  }
  return path.relative(root, dest).split(path.sep).join("/");
}

/** A backup name that does not exist yet (two replacements in the same moment must not overwrite each other). */
async function freeName(dir: string, name: string) {
  for (let i = 1; ; i++) {
    const p = path.join(dir, i === 1 ? name : name.replace(/\.xlsx$/i, ` (${i}).xlsx`));
    if (!(await stat(p).catch(() => null))) return p;
  }
}

const isLocked = (e: unknown) => ["EBUSY", "EPERM", "EACCES"].includes((e as NodeJS.ErrnoException)?.code ?? "");
/** Windows briefly locks files (antivirus, preview); a file open in Excel stays locked and fails after ~2 s. */
async function moveRetrying(from: string, to: string) {
  for (let i = 0; ; i++) {
    try {
      return await rename(from, to);
    } catch (e) {
      if (!isLocked(e) || i >= 8) throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

export class UserError extends Error {}

// ---- imports: one at a time (Part Life alone needs several GB of memory)
export interface Job {
  source: string;
  by: string;
  state: "running" | "ok" | "failed";
  startedAt: string;
  endedAt?: string;
  output: string;
}
// on globalThis: every route shares one record even if the server loads this module more than once
const g = globalThis as { __kmtUpdateJob?: Job | null };
export const currentJob = () => g.__kmtUpdateJob ?? null;

export function runImport(s: Source, by: string) {
  const job = currentJob();
  if (job?.state === "running") throw new UserError(`An update is already running (${job.source}). Wait for it to finish.`);
  const j: Job = { source: s.id, by, state: "running", startedAt: new Date().toISOString(), output: "" };
  g.__kmtUpdateJob = j;
  // fixed script name from SOURCES (checked), no request data in the command; one string because Windows needs the shell for npm
  if (!/^import:[a-z-]+$/.test(s.script)) throw new Error(`Unexpected script name ${s.script}`);
  const child = spawn(`npm run --silent ${s.script}`, { cwd: process.cwd(), shell: true, env: process.env });
  const keep = (b: Buffer) => (j.output = (j.output + b.toString()).slice(-6000));
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  const done = async (ok: boolean) => {
    if (j.state !== "running") return;
    j.state = ok ? "ok" : "failed";
    j.endedAt = new Date().toISOString();
    const last = j.output.trim().split(/\r?\n/).filter(Boolean).slice(-3).join(" | ");
    await addHistory({ at: j.endedAt, by, source: s.id, action: "update", ok, detail: last.slice(0, 400) });
  };
  child.on("error", (e) => ((j.output += `\n${e.message}`), done(false)));
  child.on("close", (code, signal) => {
    // a run that dies without a word (killed, out of memory) still says why in the history
    if (code !== 0 && !j.output.trim()) j.output = `The import stopped (exit code ${code ?? "none"}${signal ? `, ${signal}` : ""}) without a message. If the PC is low on memory, close other programs and try again.`;
    done(code === 0);
  });
  return j;
}

// ---- history (newest first, last 200)
export interface HistoryItem {
  at: string;
  by: string;
  source: string;
  action: "upload" | "update";
  ok: boolean;
  detail: string;
}
export async function loadHistory(): Promise<HistoryItem[]> {
  try {
    return JSON.parse(await readFile(HISTORY, "utf8")) as HistoryItem[];
  } catch {
    return [];
  }
}
export async function addHistory(item: HistoryItem) {
  const list = [item, ...(await loadHistory())].slice(0, 200);
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${HISTORY}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(list, null, 1));
  await rename(tmp, HISTORY);
}
