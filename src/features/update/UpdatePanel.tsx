"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { upload as blobUpload } from "@vercel/blob/client";
import { panel } from "@/components/ui";
import { safeXlsxName } from "@/features/update/sources";

interface FileInfo { rel: string; size: number; modified: string }
interface Src { id: string; title: string; folder: string; needs: string; builtAt: string | null; files: FileInfo[] }
interface Job { source: string; by: string; state: "running" | "ok" | "failed"; startedAt: string; endedAt?: string; output: string }
interface Hist { at: string; by: string; source: string; action: "upload" | "update"; ok: boolean; detail: string }
interface State { cloud?: boolean; missing?: string[]; sources: Src[]; job: Job | null; history: Hist[] }

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "never");
const mb = (b: number) => `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`;
const BTN = "inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card2 px-3.5 text-[13px] font-medium hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50";

/** Admin page: put new Excel files into a dashboard's folder, then rebuild that dashboard (ADR-024). */
export function UpdatePanel() {
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  const load = useCallback(
    () =>
      fetch("/api/update", { cache: "no-store" })
        .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
        .then(({ ok, j }) => (ok ? setData(j as State) : setError(j.error ?? "Could not load the update page.")))
        .catch(() => setError("Could not reach the server.")),
    [],
  );
  useEffect(() => {
    let live = true;
    fetch("/api/update", { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
      .then(({ ok, j }) => live && (ok ? setData(j as State) : setError(j.error ?? "Could not load the update page.")))
      .catch(() => live && setError("Could not reach the server."));
    return () => {
      live = false;
    };
  }, []);

  // while an update runs, check every 2 s (online: every 10 s, it runs on GitHub for minutes)
  const running = data?.job?.state === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, data?.cloud ? 10000 : 2000);
    return () => clearInterval(t);
  }, [running, load, data?.cloud]);

  async function upload(src: Src, file: File, replace: string) {
    setBusy(src.id);
    setNote((n) => ({ ...n, [src.id]: `Uploading ${file.name} (${mb(file.size)})…` }));
    const url = `/api/update/${src.id}/upload`;
    let r: Response | null, j: { saved?: string; error?: string };
    if (data?.cloud) {
      // online: the file goes straight to the storage (it is too big for one request), then the server files it (ADR-045)
      const name = safeXlsxName(file.name);
      const dir = replace.includes("/") ? replace.slice(0, replace.lastIndexOf("/") + 1) : "";
      try {
        if (!name) throw new Error("Only Excel .xlsx files can be uploaded.");
        await blobUpload(`${src.folder}/${dir}${name}`, file, {
          access: "private",
          handleUploadUrl: url,
          clientPayload: JSON.stringify({ name: file.name, replace: replace || null }),
          multipart: file.size > 4 * 1048576,
          onUploadProgress: (p) => setNote((n) => ({ ...n, [src.id]: `Uploading ${file.name} (${mb(file.size)})… ${Math.round(p.percentage)}%` })),
        });
        r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "kmt.uploaded", name: file.name, replace: replace || null }) }).catch(() => null);
        j = r ? await r.json().catch(() => ({})) : { error: "Could not reach the server." };
      } catch (e) {
        r = null;
        j = { error: (e as Error).message.replace(/^Vercel Blob: /, "") };
      }
    } else {
      const form = new FormData();
      form.set("file", file);
      if (replace) form.set("replace", replace);
      r = await fetch(url, { method: "POST", body: form }).catch(() => null);
      j = r ? await r.json().catch(() => ({})) : { error: "Could not reach the server." };
    }
    setNote((n) => ({ ...n, [src.id]: r?.ok ? `Saved ${j.saved}. Upload any other files, then press Update dashboard.` : `Not saved: ${j.error ?? "upload failed."}` }));
    setBusy("");
    await load();
  }

  async function run(src: Src) {
    setNote((n) => ({ ...n, [src.id]: "" }));
    const r = await fetch(`/api/update/${src.id}/run`, { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Could not reach the server." };
    if (!r?.ok) setNote((n) => ({ ...n, [src.id]: j.error ?? "Could not start the update." }));
    await load();
  }

  if (error) return <p className="rounded-2xl bg-card px-5 py-4 text-[14px] text-bad shadow-[var(--shadow)]">{error}</p>;
  if (!data) return <p className="px-1.5 text-sm text-muted">Loading…</p>;
  const title = (id: string) => data.sources.find((s) => s.id === id)?.title ?? id;

  return (
    <>
      {data.job && (
        <section aria-live="polite" className={`${panel} ${data.job.state === "failed" ? "border-bad" : ""}`}>
          <h2 className="text-[15px] font-semibold">
            {data.job.state === "running" ? `Updating ${title(data.job.source)}…` : data.job.state === "ok" ? `${title(data.job.source)} updated` : `${title(data.job.source)} update failed — the dashboard keeps its previous data`}
          </h2>
          <p className="mt-1 text-[12.5px] text-muted">
            Started {when(data.job.startedAt)} by {data.job.by}
            {data.job.endedAt ? ` · finished ${when(data.job.endedAt)}` : " · this page refreshes by itself"}
          </p>
          {data.job.output.trim() && <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-2xl bg-card2 px-4 py-3 text-[12px] leading-relaxed">{data.job.output.trim().split(/\r?\n/).filter((l) => l.trim() && !l.startsWith(">")).slice(-12).join("\n")}</pre>}
        </section>
      )}

      {!!data.missing?.length && (
        <section role="alert" className={`${panel} border-bad`}>
          <h2 className="text-[15px] font-semibold">Uploading here is not switched on yet</h2>
          <p className="mt-1 text-[13px] text-muted">
            This site still needs: <b className="text-fg">{data.missing.join(" and ")}</b> (Vercel → Storage, and Vercel → Settings → Environment Variables).
            Until then, update the Excel files in the project folders and <b>git push</b>: the data rebuilds by itself in a few minutes.
          </p>
        </section>
      )}

      {data.sources.map((s) => (
        <SourceCard key={s.id} s={s} cloud={!!data.cloud} disabled={running || busy !== "" || !!data.missing?.length} note={note[s.id]} onUpload={(f, rep) => upload(s, f, rep)} onRun={() => run(s)} />
      ))}

      <section className={panel} aria-label="Update history">
        <h2 className="text-[15px] font-semibold">History</h2>
        {data.history.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[12.5px]">
              <thead>
                <tr className="text-left text-muted">
                  {["When", "Who", "Dashboard", "What", "Result"].map((h) => (
                    <th key={h} className="border-b border-line px-2.5 py-2 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.history.map((h, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap border-b border-line px-2.5 py-2">{when(h.at)}</td>
                    <td className="border-b border-line px-2.5 py-2">{h.by}</td>
                    <td className="border-b border-line px-2.5 py-2">{title(h.source)}</td>
                    <td className="border-b border-line px-2.5 py-2">{h.action === "upload" ? `Uploaded ${h.detail}` : "Updated dashboard"}</td>
                    <td className={`border-b border-line px-2.5 py-2 ${h.ok ? "text-accent-text" : "text-bad"}`}>{h.ok ? "OK" : `Failed: ${h.detail}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-[13px] text-muted">Nothing yet.</p>
        )}
      </section>
    </>
  );
}

function SourceCard({ s, cloud, disabled, note, onUpload, onRun }: { s: Src; cloud: boolean; disabled: boolean; note?: string; onUpload: (f: File, replace: string) => void; onRun: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const replacing = useRef("");
  const pick = (replace: string) => {
    replacing.current = replace;
    input.current?.click();
  };
  return (
    <section className={panel} aria-label={s.title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold">{s.title}</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">{cloud ? "Needs" : `Folder: Desktop › Dashboard › fleet-dashboard › ${s.folder} · needs`}: {s.needs}</p>
          <p className="mt-0.5 text-[12.5px] text-muted">Dashboard last updated: <b className="font-semibold text-fg">{s.builtAt ? new Date(s.builtAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "never"}</b></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BTN} disabled={disabled} onClick={() => pick("")}>+ Add a file</button>
          <button type="button" className={`${BTN} border-transparent bg-ink text-ink-text hover:bg-ink hover:opacity-90`} disabled={disabled} onClick={onRun}>
            Update dashboard{s.id === "part-life" ? (cloud ? " (~10 min)" : " (~5 min)") : ""}
          </button>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onUpload(f, replacing.current);
        }}
      />
      {note && <p className="mt-3 rounded-2xl bg-accent-soft px-3.5 py-2.5 text-[13px]">{note}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-[12.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="border-b border-line px-2.5 py-2 font-medium">{cloud ? "Excel file" : "Excel file in the folder"}</th>
              <th className="border-b border-line px-2.5 py-2 text-right font-medium">Size</th>
              <th className="border-b border-line px-2.5 py-2 font-medium">Changed</th>
              <th className="border-b border-line px-2.5 py-2" />
            </tr>
          </thead>
          <tbody>
            {s.files.map((f) => (
              <tr key={f.rel}>
                <td className="border-b border-line px-2.5 py-2">{f.rel}</td>
                <td className="whitespace-nowrap border-b border-line px-2.5 py-2 text-right tabular-nums">{mb(f.size)}</td>
                <td className="whitespace-nowrap border-b border-line px-2.5 py-2">{when(f.modified)}</td>
                <td className="border-b border-line px-2.5 py-1.5 text-right">
                  <button type="button" className={BTN} disabled={disabled} onClick={() => pick(f.rel)} aria-label={`Replace ${f.rel}`}>Replace</button>
                </td>
              </tr>
            ))}
            {!s.files.length && (
              <tr>
                <td colSpan={4} className="px-2.5 py-3 text-muted">{cloud ? "No Excel files yet. Use + Add a file." : "No Excel files in this folder."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
