// Update data on the hosted site (ADR-045). Vercel keeps no files and cannot run the imports (Part Life needs several GB
// for minutes), so: workbooks live in a private Vercel Blob store at "<folder>/<file>", backups at "<folder>/_old/…";
// "Update dashboard" starts the GitHub workflow .github/workflows/update-data.yml, which downloads the workbooks through
// short-lived signed links, runs the same npm import, commits data/ and pushes; Vercel then redeploys with the new data.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { copy, del, get, head, issueSignedToken, list, presignUrl, put } from "@vercel/blob";
import type { Source } from "@/features/update/sources";
import { SOURCES } from "@/features/update/sources";
import type { FileInfo, HistoryItem, Job } from "./updateService";

/** On Vercel (production or preview). `vercel env pull` writes VERCEL_ENV=development, so a local server never matches. */
export const CLOUD = ["production", "preview"].includes(process.env.VERCEL_ENV ?? "");

const BACKUP = "_old";
const HIST = "_history/";
const WORKFLOW = "update-data.yml";
const REPO = `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}`;
/** Folders an import reads: the part-awaiting import also runs the PO import, and the PO import reads the hold workbook. */
const READS: Record<string, string[]> = { "part-awaiting": ["Vehicle Hold For Parts", "PO DATA"], po: ["PO DATA", "Vehicle Hold For Parts"] };
const readsOf = (s: Source) => READS[s.id] ?? [s.folder];

const isLive = (pathname: string, folder: string) => pathname.startsWith(`${folder}/`) && !pathname.includes(`/${BACKUP}/`) && /\.xlsx$/i.test(pathname);

const STORE = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const NO_STORE = "File storage is not connected to this site yet (Vercel → Storage → Blob).";

async function blobsIn(folder: string) {
  if (!STORE()) return []; // until the Blob store is connected the page still opens, with empty file lists
  const out = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix: `${folder}/`, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out.filter((b) => isLive(b.pathname, folder));
}

export async function listFiles(s: Source): Promise<FileInfo[]> {
  return (await blobsIn(s.folder))
    .map((b) => ({ rel: b.pathname.slice(s.folder.length + 1), size: b.size, modified: new Date(b.uploadedAt).toISOString() }))
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

/** "Dashboard last updated": the import's own timestamp inside its data file (file dates are deploy dates here). */
export async function builtAt(s: Source) {
  try {
    const j = JSON.parse(await readFile(path.join(process.cwd(), "data", s.store), "utf8")) as { updatedAt?: string };
    return j.updatedAt ?? null;
  } catch {
    return null;
  }
}

const stamp = () => new Date().toISOString().slice(0, 23).replace(/[:T.]/g, "-");
/** Keeps a copy of a workbook under _old/ before it is overwritten or removed, so nothing is ever lost. */
export const backup = async (pathname: string) => {
  const dir = path.posix.dirname(pathname);
  await copy(pathname, `${dir}/${BACKUP}/${stamp()} ${path.posix.basename(pathname)}`, { access: "private", addRandomSuffix: false });
};
export const exists = async (pathname: string) => !!(await head(pathname).catch(() => null));
export { del };

// ---- history: one small blob per upload, never overwritten (so no stale cached copy); updates come from GitHub's run list
export async function addUploadHistory(item: HistoryItem) {
  await put(`${HIST}${item.at.replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.json`, JSON.stringify(item), {
    access: "private",
    addRandomSuffix: false,
    contentType: "application/json",
  });
}
async function uploadHistory(): Promise<HistoryItem[]> {
  if (!STORE()) return [];
  const { blobs } = await list({ prefix: HIST, limit: 1000 });
  const newest = blobs.sort((a, b) => b.pathname.localeCompare(a.pathname)).slice(0, 30);
  const items = await Promise.all(
    newest.map((b) =>
      get(b.pathname, { access: "private" })
        .then((r) => (r?.statusCode === 200 ? (new Response(r.stream).json() as Promise<HistoryItem>) : null))
        .catch(() => null),
    ),
  );
  return items.filter((x): x is HistoryItem => !!x);
}

// ---- the import, run by GitHub Actions
const gh = (p: string, init?: RequestInit) =>
  fetch(`https://api.github.com/repos/${REPO}${p}`, {
    ...init,
    cache: "no-store",
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", ...init?.headers },
  });

interface Run { status: string; conclusion: string | null; created_at: string; updated_at: string; display_title: string; html_url: string }
async function runs(): Promise<Run[]> {
  const r = await gh(`/actions/workflows/${WORKFLOW}/runs?per_page=30&event=workflow_dispatch`);
  if (!r.ok) return [];
  return ((await r.json()) as { workflow_runs: Run[] }).workflow_runs;
}
// run-name in the workflow is "<source id> · <user>"
const parseTitle = (t: string) => {
  const [source, by] = t.split(" · ");
  return { source: SOURCES.some((s) => s.id === source) ? source : "unknown", by: by ?? "" };
};
const toJob = (r: Run): Job => {
  const done = r.status === "completed";
  const ok = r.conclusion === "success";
  return {
    ...parseTitle(r.display_title),
    state: !done ? "running" : ok ? "ok" : "failed",
    startedAt: r.created_at,
    endedAt: done ? r.updated_at : undefined,
    output: !done
      ? "Building the new data from the Excel files. This takes 1-3 minutes (Part Life about 8). The website shows it about a minute after it finishes."
      : ok
        ? "Done. The website switches to the new data about a minute after this (refresh the dashboard then)."
        : `The update stopped with an error. Details: ${r.html_url}`,
  };
};

export async function currentJob(): Promise<Job | null> {
  const r = (await runs())[0];
  return r ? toJob(r) : null;
}

export async function history(): Promise<HistoryItem[]> {
  const [up, rs] = await Promise.all([uploadHistory(), runs()]);
  const updates: HistoryItem[] = rs.map((r) => {
    const j = toJob(r);
    return { at: j.endedAt ?? j.startedAt, by: j.by, source: j.source, action: "update", ok: j.state !== "failed", detail: j.state === "running" ? "running" : j.state === "failed" ? r.html_url : "" };
  });
  return [...up, ...updates].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
}

/** Starts the import on GitHub with a signed download link per workbook it reads (valid for 1 hour, read-only). */
export async function startImport(s: Source, by: string) {
  if (!STORE()) throw new Error(NO_STORE);
  if (!process.env.GITHUB_TOKEN) throw new Error("The GITHUB_TOKEN setting is missing on this site, so the update cannot start.");
  const job = await currentJob();
  if (job?.state === "running") throw new Error(`An update is already running (${job.source}). Wait for it to finish.`);
  const validUntil = Date.now() + 3600_000;
  const signed = await issueSignedToken({ operations: ["get"], pathname: "*", validUntil });
  const files = [];
  for (const folder of readsOf(s))
    for (const b of await blobsIn(folder))
      files.push({ path: b.pathname, url: (await presignUrl(signed, { operation: "get", pathname: b.pathname, access: "private", validUntil })).presignedUrl });
  if (!files.some((f) => f.path.startsWith(`${s.folder}/`))) throw new Error(`There are no Excel files for ${s.title} yet. Add them first.`);
  const r = await gh(`/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    body: JSON.stringify({ ref: "main", inputs: { source: s.id, by, files: JSON.stringify(files) } }),
  });
  if (!r.ok) throw new Error(`Could not start the update (GitHub ${r.status}). Check the GITHUB_TOKEN setting.`);
}
