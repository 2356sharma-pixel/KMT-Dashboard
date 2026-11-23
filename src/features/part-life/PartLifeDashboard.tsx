"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MultiSelect } from "@/components/MultiSelect";
import { MoonIcon, type RailItem, SectionRail, SunIcon, useTheme } from "@/components/SectionRail";
import { BarChart, field, Kpi, linkBtn, panel, Panel, pct, rs, Table, td, th, uniq } from "@/components/ui";
import { LABELS } from "./km";
import { cpkm, dayOf, filterEvents, fmtDay, ordinal, summarize, type Summary } from "./stats";
import { E, type Event, type PartFile, type PartLifeIndex, type PartSummary } from "./types";

const km = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "–" : Math.round(x).toLocaleString("en-IN"));
/** cost per km: small values keep up to 4 decimals so they never show as ₹0 */
const rsKm = (x: number | null | undefined) =>
  x == null || !Number.isFinite(x) ? "–" : `₹${x.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(x) < 1 ? 4 : 2 })}`;
const partNos = (p: PartSummary) => (p.partNo ? p.partNo.split(", ") : []);

const BADGE = "inline-flex items-center gap-[9px] rounded-full border border-line bg-card px-4 py-2.5 text-[13px] text-fg shadow-[var(--shadow)]";
const RAIL_BASE: RailItem[] = [
  { id: "top", label: "Dashboard", icon: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></> },
  { id: "filters", label: "Filters", icon: <path d="M4 5h16l-6 8v5l-4 2v-7z" /> },
  { id: "parts", label: "Parts", icon: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /> },
];
const RAIL_DETAIL: RailItem[] = [
  { id: "overview", label: "Overview", icon: <><path d="M5 19a9 9 0 1 1 14 0" /><path d="M12 14l4-4" /></> },
  { id: "fitments", label: "Fitments", icon: <path d="M5 20V10M12 20V4M19 20v-7" /> },
  { id: "model-year", label: "Model & year", icon: <><path d="M3 16V8h11v8M14 11h4l3 3v2h-7" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></> },
  { id: "top20", label: "Top 20 vehicles", icon: <path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5a2 2 0 002 4M16 6h3a2 2 0 01-2 4M12 13v4M9 20h6M10 17h4" /> },
  { id: "life-by-vehicle", label: "Life by vehicle", icon: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></> },
  { id: "early-failures", label: "Early failures", icon: <><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17v.5" /></> },
];

export function PartLifeDashboard() {
  const { theme, toggle } = useTheme();
  const [index, setIndex] = useState<PartLifeIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  // the six filters
  const [names, setNames] = useState<string[]>([]);
  const [nos, setNos] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [years, setYears] = useState<string[]>([]);
  const [vehicles, setVehicles] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [loaded, setLoaded] = useState<Record<number, PartFile>>({});
  const [failed, setFailed] = useState<Record<number, string>>({});
  const requested = useRef(new Set<number>());
  const [detailId, setDetailId] = useState<number | null>(null);
  const [shown, setShown] = useState(50);

  useEffect(() => {
    fetch("/api/part-life", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "The server could not provide the Part Life data.");
        setIndex(j);
      })
      .catch((e: Error) => setError(e.message === "Failed to fetch" ? "Could not load the Part Life data. Check your connection and refresh the page." : e.message));
  }, []);

  const opts = useMemo(() => {
    if (!index) return null;
    const namesByNo = new Map<string, string[]>();
    for (const p of index.parts) for (const n of partNos(p)) (namesByNo.get(n) ?? namesByNo.set(n, []).get(n)!).push(p.name);
    return {
      // each name shows its part numbers and each number its part names, and both are searchable either way
      names: index.parts
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => ({ value: p.name, hint: p.partNo ? `Part no. ${p.partNo}` : "" })),
      nos: uniq(index.parts.flatMap(partNos)).map((n) => ({ value: n, hint: namesByNo.get(n)?.join(" · ") })),
    };
  }, [index]);

  // parts chosen by name or by part number
  const selected = useMemo(() => {
    if (!index) return [];
    const nameSet = new Set(names);
    const noSet = new Set(nos);
    return index.parts.filter((p) => nameSet.has(p.name) || partNos(p).some((n) => noSet.has(n)));
  }, [index, names, nos]);

  // Model, year and vehicle choices: only vehicles where a selected part was changed (all vehicles when none is chosen).
  const vehOpts = useMemo(() => {
    if (!index) return { models: [], years: [], vehicles: [] };
    const ids = new Set(selected.flatMap((p) => loaded[p.id]?.events.map((e) => e[E.veh]) ?? []));
    const vs = ids.size ? [...ids].map((i) => index.vehicles[i]) : index.vehicles;
    const inModel = vs.filter((v) => !models.length || models.includes(v.model));
    const inYear = inModel.filter((v) => !years.length || years.includes(v.year));
    return {
      models: uniq(vs.map((v) => v.model).filter(Boolean)),
      years: uniq(inModel.map((v) => v.year).filter(Boolean)),
      vehicles: uniq(inYear.map((v) => v.no)),
    };
  }, [index, selected, loaded, models, years]);

  useEffect(() => {
    for (const p of selected) {
      if (requested.current.has(p.id)) continue;
      requested.current.add(p.id);
      fetch(`/api/part-life/${p.id}`, { cache: "no-store" })
        .then(async (r) => {
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || "Could not load this part.");
          setLoaded((m) => ({ ...m, [p.id]: j }));
        })
        .catch((e: Error) => {
          requested.current.delete(p.id);
          setFailed((m) => ({ ...m, [p.id]: e.message }));
        });
    }
  }, [selected]);

  const rows = useMemo(() => {
    if (!index) return [];
    const f = { models, years, vehicles, from: from ? dayOf(from) : undefined, to: to ? dayOf(to) : undefined };
    return selected.map((p) => ({ p, s: loaded[p.id] ? summarize(filterEvents(loaded[p.id].events, index.vehicles, f), index.vehicles) : null }));
  }, [index, selected, loaded, models, years, vehicles, from, to]);

  const detail = rows.find((r) => r.p.id === detailId) ?? rows[0];

  const clearAll = () => {
    setNames([]);
    setNos([]);
    setModels([]);
    setYears([]);
    setVehicles([]);
    setFrom("");
    setTo("");
    setShown(50);
  };

  if (error) return <p className="p-6 text-sm text-muted" role="alert">{error}</p>;
  if (!index || !opts) return <p className="p-6 text-sm text-muted" role="status">Loading Part Life data…</p>;

  const excelHref = (id: number) => {
    const q = new URLSearchParams();
    models.forEach((m) => q.append("model", m));
    years.forEach((y) => q.append("year", y));
    vehicles.forEach((v) => q.append("vehicle", v));
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    return `/api/part-life/${id}/excel?${q}`;
  };
  const split = Object.entries(index.kmSplit).map(([k, v]) => `${k} ${v.toLocaleString("en-IN")}`).join(" · ");
  const anyFilter = names.length + nos.length + models.length + years.length + vehicles.length > 0 || !!from || !!to;

  return (
    <div className="h-full scroll-pt-[84px] lg:scroll-pt-[240px] overflow-y-auto">
      <div className="mx-auto grid max-w-[1760px] gap-[18px] px-3 pb-3 sm:px-[18px] sm:pb-[18px]">
        <SectionRail items={detail?.s ? [...RAIL_BASE, ...RAIL_DETAIL] : RAIL_BASE} theme={theme} onToggleTheme={toggle} />
        <div className="flex min-w-0 flex-col gap-4">
        <header id="top" className="flex scroll-mt-4 flex-wrap items-center justify-between gap-4 px-1.5 pt-1">
          <div>
            <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.4px] sm:text-[26px]">Part Life Dashboard</h1>
            <p className="mt-0.5 text-[13px] text-muted">
              Store parts issued to vehicles, {index.parts.length.toLocaleString("en-IN")} parts, {index.vehicles.length.toLocaleString("en-IN")} vehicles
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <span className={BADGE}>
              <i className="size-2 rounded-full bg-accent" aria-hidden="true" />
              {fmtDay(dayOf(index.from))} – {fmtDay(dayOf(index.to))}
            </span>
            <span className={BADGE}>
              Data updated {new Date(index.updatedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
            </span>
            <button type="button" onClick={toggle} aria-label="Switch between light and dark mode" className={`${BADGE} cursor-pointer hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent`}>
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
          </div>
        </header>

        <section id="filters" className={`${panel} z-20 scroll-mt-4 lg:sticky lg:top-[78px]`} aria-label="Filters">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Filters</h2>
            {anyFilter && (
              <button type="button" onClick={clearAll} className="min-h-11 rounded-xl px-3 text-sm text-accent-text hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
                Clear all
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <MultiSelect label="Part name" options={opts.names} selected={names} onChange={setNames} allText="Choose parts" placeholder="Type part name or number" />
            <MultiSelect label="Part number" options={opts.nos} selected={nos} onChange={setNos} allText="Choose numbers" placeholder="Type number or part name" numbersMatchValueOnly />
            <MultiSelect label="Vehicle model" options={vehOpts.models} selected={models} onChange={(v) => { setModels(v); setYears([]); setVehicles([]); }} />
            <MultiSelect label="Model year" options={vehOpts.years} selected={years} onChange={(v) => { setYears(v); setVehicles([]); }} />
            <MultiSelect label="Vehicle no." options={vehOpts.vehicles} selected={vehicles} onChange={setVehicles} />
            <label className="text-xs text-muted">From date
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${field} mt-1`} />
            </label>
            <label className="text-xs text-muted">To date
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${field} mt-1`} />
            </label>
          </div>
        </section>

        {selected.length === 0 ? (
          <AllParts parts={index.parts} onPick={(p) => setNames([p.name])} />
        ) : (
          <Panel id="parts" title="Average life by part" sub="Each selected part with the filters applied. Click a part to see its details below.">
            <Table head={["Part", "Part no.", "Vehicles", "Changes", "Avg first life (km)", "Avg life after change (km)", "Avg cost / km (2nd onwards)", "Flagged"]}>
              {rows.map(({ p, s }) => (
                <tr key={p.id} className={detail?.p.id === p.id ? "bg-accent-soft" : "hover:bg-card2"}>
                  <td className={`${td} max-w-80`}>
                    <button type="button" onClick={() => { setDetailId(p.id); setShown(50); }} aria-pressed={detail?.p.id === p.id} className={linkBtn}>{p.name}</button>
                  </td>
                  <td className={td}>{p.partNo || "–"}</td>
                  {s ? (
                    <>
                      <td className={td}>{s.vehicles.toLocaleString("en-IN")}</td>
                      <td className={td}>{s.changes.toLocaleString("en-IN")}</td>
                      <td className={td}>{km(s.avgFirst)}</td>
                      <td className={`${td} font-semibold`}>{km(s.avgAfter)}</td>
                      <td className={td}>{rsKm(s.costPerKm)}</td>
                      <td className={td}>{s.flagged.toLocaleString("en-IN")}</td>
                    </>
                  ) : (
                    <td className={`${td} text-muted`} colSpan={6}>{failed[p.id] ?? "Loading…"}</td>
                  )}
                </tr>
              ))}
            </Table>
          </Panel>
        )}

        {detail?.s && <PartDetail name={detail.p.name} s={detail.s} index={index} excelHref={excelHref(detail.p.id)} shown={shown} setShown={setShown} pickedVehicles={vehicles} />}

        <p className="pb-4 text-xs text-muted">KM source across all lines: {split}. Missing and impossible readings are filled with the agreed KM method (km_reading.py, all parts of the truck).</p>
        </div>
      </div>
    </div>
  );
}

type SortKey = "name" | "partNo" | "vehicles" | "changes" | "avgFirst" | "avgAfter" | "costPerKm";
const COLS: Array<[SortKey, string]> = [
  ["name", "Part"],
  ["partNo", "Part no."],
  ["vehicles", "Vehicles"],
  ["changes", "Changes"],
  ["avgFirst", "Avg first life (km)"],
  ["avgAfter", "Avg life after change (km)"],
  ["costPerKm", "Avg cost / km (2nd onwards)"],
];
const PAGE = 200;

/** Every part with its whole-fleet averages: sort by any column, 200 rows at a time. */
function AllParts({ parts, onPick }: { parts: PartSummary[]; onPick: (p: PartSummary) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "changes", desc: true });
  const [limit, setLimit] = useState(PAGE);

  const list = useMemo(() => {
    const { key, desc } = sort;
    return parts.slice().sort((a, b) => {
      const x = a[key];
      const y = b[key];
      // blanks always last
      if (x == null || x === "") return y == null || y === "" ? 0 : 1;
      if (y == null || y === "") return -1;
      const c = typeof x === "string" ? x.localeCompare(String(y)) : x - (y as number);
      return desc ? -c : c;
    });
  }, [parts, sort]);

  const sortBy = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "name" && key !== "partNo" }));
    setLimit(PAGE);
  };

  return (
    <Panel
      id="parts"
      title="All parts"
      sub={`All ${parts.length.toLocaleString("en-IN")} parts, whole fleet, every date. Click a part to see its details with the vehicle and date filters applied; click a column heading to sort.`}
    >
      <p className="mt-2 text-xs text-muted" aria-live="polite">
        {list.length.toLocaleString("en-IN")} {list.length === 1 ? "part" : "parts"}
        {list.length > limit ? `, showing the first ${limit.toLocaleString("en-IN")}` : ""}
      </p>
      <div className="mt-2 max-h-[40rem] overflow-y-auto">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="sticky top-0 bg-card">
              <tr className="border-b border-line">
                {COLS.map(([key, label]) => (
                  <th key={key} className={th} scope="col" aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
                    <button type="button" onClick={() => sortBy(key)} className="inline-flex items-center gap-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent">
                      {label}
                      <span aria-hidden>{sort.key === key ? (sort.desc ? "↓" : "↑") : ""}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.slice(0, limit).map((p) => (
                <tr key={p.id} className="hover:bg-card2">
                  <td className={`${td} max-w-80`}>
                    <button type="button" onClick={() => onPick(p)} className={linkBtn}>{p.name}</button>
                  </td>
                  <td className={td}>{p.partNo || "–"}</td>
                  <td className={td}>{p.vehicles.toLocaleString("en-IN")}</td>
                  <td className={td}>{p.changes.toLocaleString("en-IN")}</td>
                  <td className={td}>{km(p.avgFirst)}</td>
                  <td className={td}>{km(p.avgAfter)}</td>
                  <td className={td}>{rsKm(p.costPerKm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {list.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
          Show {Math.min(PAGE, list.length - limit).toLocaleString("en-IN")} more ({(list.length - limit).toLocaleString("en-IN")} left)
        </button>
      )}
    </Panel>
  );
}

/** Every vehicle that reached fitment n, longest life first; lives not counted in the averages are marked. */
function FitmentVehicles({ n, s, index, onClose, onLedger }: { n: number; s: Summary; index: PartLifeIndex; onClose: () => void; onLedger: (veh: number) => void }) {
  const rows = s.byVehicle
    .map((v) => v.changes.find((c) => c[E.n] === n))
    .filter((e): e is Event => !!e)
    .sort((a, b) => (b[E.life] ?? -Infinity) - (a[E.life] ?? -Infinity));
  const counted = rows.filter((e) => cpkm(e) != null).length;
  return (
    <div className="mt-4 rounded-2xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Vehicles at {ordinal(n)} LIFE: {counted.toLocaleString("en-IN")} counted
          {rows.length > counted ? ` (+${(rows.length - counted).toLocaleString("en-IN")} with life 0 or less / no km, not counted)` : ""}
        </h3>
        <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-3 text-sm text-accent-text hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
          Close
        </button>
      </div>
      <div className="mt-2 max-h-[28rem] overflow-y-auto">
        <Table head={["Vehicle", "Vehicle model", "Model year", "Branch", "Bill date", "KM reading", "Life (km)", "Rate", "CPKM"]}>
          {rows.map((e) => {
            const info = index.vehicles[e[E.veh]];
            const bad = cpkm(e) == null;
            return (
              <tr key={e[E.veh]}>
                <td className={`${td} font-medium`}><button type="button" onClick={() => onLedger(e[E.veh])} className={linkBtn} title="Open this vehicle's ledger">{info.no}</button></td>
                <td className={td}>{info.model}</td>
                <td className={td}>{info.year || "–"}</td>
                <td className={td}>{index.branches?.[e[E.branch]] ?? "–"}</td>
                <td className={td}>{fmtDay(e[E.day])}</td>
                <td className={td}>{km(e[E.km])}</td>
                <td className={`${td} ${bad ? "font-semibold text-bad" : ""}`}>{km(e[E.life])}</td>
                <td className={td}>{rs(e[E.rate])}</td>
                <td className={td}>{rsKm(cpkm(e))}</td>
              </tr>
            );
          })}
        </Table>
      </div>
    </div>
  );
}

/** One vehicle's history of the selected part: every fitment top to bottom, with totals. */
function VehicleLedger({ veh, name, s, index, onClose }: { veh: number; name: string; s: Summary; index: PartLifeIndex; onClose: () => void }) {
  const v = s.byVehicle.find((x) => x.veh === veh);
  const info = index.vehicles[veh];
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  if (!v) return null;
  const after = v.changes.filter((c) => c[E.n] >= 2).map(cpkm).filter((x): x is number => x != null && x > 0);
  const avgCpkm = after.length ? after.reduce((a, b) => a + b, 0) / after.length : null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="ledger-title" className="w-full max-w-5xl rounded-3xl bg-card p-4 shadow-[0_12px_32px_rgba(20,25,20,.25)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="ledger-title" className="text-lg font-semibold">{info.no} · {info.model || "–"} · {info.year || "–"}</h2>
            <p className="mt-0.5 text-sm text-muted">{name}</p>
          </div>
          <button ref={close} type="button" onClick={onClose} className="min-h-11 rounded-xl border border-line px-4 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
            Close
          </button>
        </div>
        <div className="mt-4">
          <Table head={["#", "Bill date", "Branch", "KM reading", "KM source", "Life (km)", "Days run", "Rate", "CPKM"]}>
            {v.changes.map((c) => {
              const bad = c[E.life] != null && c[E.life]! <= 0;
              return (
                <tr key={c[E.n]}>
                  <td className={td}>{c[E.n]}</td>
                  <td className={td}>{fmtDay(c[E.day])}</td>
                  <td className={td}>{index.branches?.[c[E.branch]] ?? "–"}</td>
                  <td className={td}>{km(c[E.km])}</td>
                  <td className={`${td} ${LABELS[c[E.label]] === "BILL" ? "" : "text-muted"}`}>{LABELS[c[E.label]] === "BILL" ? "Bill" : LABELS[c[E.label]].toLowerCase()}</td>
                  <td className={`${td} ${bad ? "font-semibold text-bad" : ""}`}>{km(c[E.life])}</td>
                  <td className={td}>{c[E.days] ?? "–"}</td>
                  <td className={td}>{rs(c[E.rate])}</td>
                  <td className={td}>{rsKm(cpkm(c))}</td>
                </tr>
              );
            })}
          </Table>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Fitments", String(v.fitments)],
            ["Changes", String(v.fitments - 1)],
            ["Km covered (2nd onwards)", `${km(v.totalKm)} km`],
            ["Total cost (sum of rates)", rs(v.totalAmt)],
            ["Avg life after change", `${km(v.avgAfter)} km`],
            ["Avg CPKM (2nd onwards)", rsKm(avgCpkm)],
          ].map(([k, val]) => (
            <div key={k} className="rounded-2xl bg-card2 p-3">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{val}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">Dates follow the date filter; life is always measured from this vehicle&apos;s previous fitment. Red = life of 0 or less, left out of averages.</p>
      </section>
    </div>
  );
}

/** Average life per fitment and per model + year for the selected part. */
function LifeCharts({ s }: { s: Summary }) {
  const fit = s.fitments
    .filter((f) => f.fitment !== "ALL" && f.avgLife != null)
    .map((f) => ({ label: `${ordinal(f.fitment as number)} LIFE`, value: f.avgLife!, tip: `${f.vehicles.toLocaleString("en-IN")} vehicles` }));
  const my = s.modelYear
    .filter((m) => m.avgAfter != null && m.changesCounted > 0)
    .sort((a, b) => b.changesCounted - a.changesCounted)
    .slice(0, 12)
    .sort((a, b) => b.avgAfter! - a.avgAfter!)
    .map((m) => ({ label: `${m.model || "–"} · ${m.year || "–"}`, value: m.avgAfter!, tip: `${m.vehicles} vehicles, ${m.changesCounted} changes` }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <BarChart title="Average life by fitment" sub="Km. First life counts from 0 km." rows={fit} />
      <BarChart title="Average life after change by model and year" sub="Km, 2nd fitment onwards. The 12 groups with the most changes, longest life first." rows={my} />
    </div>
  );
}

const EARLY_SHARE = 0.5; // early failure = life below half the part's average life after change

/** Changes (2nd fitment onwards) that lasted less than half the average life after change, shortest share first. */
function EarlyFailures({ s, index, onLedger }: { s: Summary; index: PartLifeIndex; onLedger: (veh: number) => void }) {
  const avg = s.fitments[s.fitments.length - 1].avgLife;
  const [limit, setLimit] = useState(100);
  if (!avg) return null;
  const rows = s.byVehicle
    .flatMap((v) => v.changes)
    .filter((e) => e[E.n] >= 2 && cpkm(e) != null && e[E.life]! < avg * EARLY_SHARE)
    .sort((a, b) => a[E.life]! - b[E.life]!);
  return (
    <Panel
      id="early-failures"
      title={`Early failures: ${rows.length.toLocaleString("en-IN")}`}
      sub={`Changes (2nd fitment onwards) that lasted less than ${Math.round(EARLY_SHARE * 100)}% of this part's average life after change (${km(avg)} km), shortest first. Click a vehicle to see its ledger.`}
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No early failures for these filters.</p>
      ) : (
        <>
          <div className="max-h-[32rem] overflow-y-auto">
            <Table head={["Vehicle", "Vehicle model", "Model year", "Branch", "Fitment", "Bill date", "Life (km)", "% of average", "Rate", "CPKM"]}>
              {rows.slice(0, limit).map((e) => {
                const info = index.vehicles[e[E.veh]];
                return (
                  <tr key={`${e[E.veh]}-${e[E.n]}`}>
                    <td className={`${td} font-medium`}>
                      <button type="button" onClick={() => onLedger(e[E.veh])} className={linkBtn} title="Open this vehicle's ledger">{info.no}</button>
                    </td>
                    <td className={td}>{info.model}</td>
                    <td className={td}>{info.year || "–"}</td>
                    <td className={td}>{index.branches?.[e[E.branch]] ?? "–"}</td>
                    <td className={td}>{ordinal(e[E.n])}</td>
                    <td className={td}>{fmtDay(e[E.day])}</td>
                    <td className={td}>{km(e[E.life])}</td>
                    <td className={td}>{pct(e[E.life]! / avg)}</td>
                    <td className={td}>{rs(e[E.rate])}</td>
                    <td className={td}>{rsKm(cpkm(e))}</td>
                  </tr>
                );
              })}
            </Table>
          </div>
          {rows.length > limit && (
            <button type="button" onClick={() => setLimit((n) => n + 200)} className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
              Show more ({(rows.length - limit).toLocaleString("en-IN")} left)
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

function PartDetail({ name, s, index, excelHref, shown, setShown, pickedVehicles }: {
  name: string;
  /** vehicle numbers chosen in the Vehicle no. filter: shown as ledger buttons on the fitment table */
  pickedVehicles: string[];
  s: Summary;
  index: PartLifeIndex;
  excelHref: string;
  shown: number;
  setShown: (f: (n: number) => number) => void;
}) {
  const [openFit, setOpenFit] = useState<number | null>(null);
  const [ledgerVeh, setLedgerVeh] = useState<number | null>(null);
  const picked = new Set(pickedVehicles);
  const pickedRows = s.byVehicle.filter((v) => picked.has(index.vehicles[v.veh].no));
  const excel = (
    <a href={excelHref} className="inline-flex min-h-11 items-center rounded-full bg-fg px-4 text-sm font-medium text-card focus-visible:outline-2 focus-visible:outline-accent">
      Download Excel
    </a>
  );
  if (s.changes === 0) {
    return (
      <Panel title={name} action={excel}>
        <p className="text-sm text-muted">No changes of this part match these filters. Widen the date range or clear a filter.</p>
      </Panel>
    );
  }
  const br = (i: number) => index.branches?.[i] ?? "–";
  const fixes = s.byVehicle.flatMap((v) => v.changes).filter((e) => LABELS[e[E.label]] !== "BILL");
  const all = s.fitments[s.fitments.length - 1];
  const fits = Array.from({ length: s.maxN }, (_, i) => i + 1);
  const topN = s.top20.reduce((m, v) => Math.max(m, v.fitments), 0);
  const kmCell = (e: Event) => (
    <>
      {km(e[E.km])}
      {LABELS[e[E.label]] !== "BILL" && (
        <span className="ml-1 text-xs text-muted" title={`Filled by the KM method; bill showed ${km(e[E.bill])}`}>
          ({LABELS[e[E.label]]})
        </span>
      )}
    </>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <h2 className="text-lg font-semibold">{name}</h2>
        {excel}
      </div>
      <div id="overview" className="kpis grid scroll-mt-4 grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi label="Avg first life" value={`${km(s.avgFirst)} km`} note="KM reading at the first fitment" icon={<path d="M4 19h16M6 15l4-8 4 6 4-10" />} />
        <Kpi label="Avg life after change" value={`${km(all.avgLife)} km`} note="2nd fitment onwards" icon={<><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></>} />
        <Kpi label="Avg cost / km" value={rsKm(s.costPerKm)} note="Rate ÷ life, 2nd fitment onwards" icon={<path d="M7 5h10M7 9h10M7 5c5 0 7 2 7 4s-2 4-7 4l7 6" />} />
        <Kpi label="Vehicles" value={s.vehicles.toLocaleString("en-IN")} icon={<><path d="M3 16V8h11v8M14 11h4l3 3v2h-7" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></>} />
        <Kpi label="Changes counted" value={all.vehicles.toLocaleString("en-IN")} note="2nd fitment onwards" icon={<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />} />
        <Kpi label="KM filled" value={fixes.length.toLocaleString("en-IN")} note="Missing or impossible km, filled by the KM method" icon={<><path d="M5 19a9 9 0 1 1 14 0" /><path d="M12 14l4-4" /></>} />
      </div>

      <LifeCharts s={s} />

      <Panel
        id="fitments"
        title="Average life at every fitment"
        sub={`All ${s.vehicles.toLocaleString("en-IN")} vehicles. First life = km reading at the first fitment. Second life = second km reading minus first, and so on. Only positive lives are counted. Click a fitment to see its vehicles.`}
      >
        {pickedRows.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Ledger:</span>
            {pickedRows.map((v) => (
              <button
                key={v.veh}
                type="button"
                onClick={() => setLedgerVeh(v.veh)}
                className="inline-flex min-h-9 items-center rounded-full bg-accent-soft px-3 text-sm font-medium text-accent-text hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent"
              >
                {index.vehicles[v.veh].no}
              </button>
            ))}
          </div>
        )}
        <Table head={["Fitment", "Vehicles reaching it", "Average life (km)", "Total km covered", "Avg cost / km (Rs.)", "Share of fleet"]}>
          {s.fitments.map((f) => (
            <tr key={f.fitment} className={f.fitment === "ALL" ? "font-semibold" : ""}>
              <td className={td}>
                {f.fitment === "ALL" ? (
                  "ALL CHANGES (2ND ONWARDS)"
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpenFit(openFit === f.fitment ? null : (f.fitment as number))}
                    aria-expanded={openFit === f.fitment}
                    className={linkBtn}
                  >
                    {openFit === f.fitment ? "▾" : "▸"} {ordinal(f.fitment)} LIFE
                  </button>
                )}
              </td>
              <td className={td}>{f.vehicles.toLocaleString("en-IN")}</td>
              <td className={td}>{km(f.avgLife)}</td>
              <td className={td}>{km(f.totalKm)}</td>
              <td className={td}>{f.fitment === "ALL" ? "–" : rsKm(f.costPerKm)}</td>
              <td className={td}>{f.share == null ? "–" : pct(f.share)}</td>
            </tr>
          ))}
        </Table>
        {ledgerVeh != null && <VehicleLedger veh={ledgerVeh} name={name} s={s} index={index} onClose={() => setLedgerVeh(null)} />}
        {openFit != null && <FitmentVehicles n={openFit} s={s} index={index} onClose={() => setOpenFit(null)} onLedger={setLedgerVeh} />}
      </Panel>

      <Panel id="model-year" title="Average life by vehicle model and model year" sub="Life in km. Only positive lives are counted.">
        <Table head={["Vehicle model", "Model year", "Vehicles", "Avg first life", "Avg life after change", "Changes counted", ...fits.slice(1).map((n) => `Avg ${ordinal(n).toLowerCase()} life`)]}>
          {s.modelYear.map((m) => (
            <tr key={`${m.model}|${m.year}`}>
              <td className={td}>{m.model || "–"}</td>
              <td className={td}>{m.year || "–"}</td>
              <td className={td}>{m.vehicles}</td>
              <td className={td}>{km(m.avgFirst)}</td>
              <td className={td}>{km(m.avgAfter)}</td>
              <td className={td}>{m.changesCounted}</td>
              {m.byFitment.slice(1).map((x, i) => <td key={i} className={td}>{km(x)}</td>)}
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel id="top20" title="Top 20 vehicles" sub="Most fitments, then highest total amount. Total amount = sum of the rate of every fitment; avg cost / km = total amount ÷ km covered from the 2nd fitment.">
        <Table
          head={[
            "Rank", "Branch", "Vehicle", "Vehicle model", "Model year", "Total fitments", "Changes",
            ...Array.from({ length: topN }, (_, i) => `${ordinal(i + 1).toLowerCase()} life (km)`),
            "Avg life after change", "Shortest", "Longest", "Total km covered", "Total amount", "Avg cost / km", "First bill", "Last bill",
          ]}
        >
          {s.top20.map((v, i) => {
            const info = index.vehicles[v.veh];
            return (
              <tr key={v.veh}>
                <td className={td}>{i + 1}</td>
                <td className={td}>{br(v.branch)}</td>
                <td className={`${td} font-medium`}><button type="button" onClick={() => setLedgerVeh(v.veh)} className={linkBtn} title="Open this vehicle's ledger">{info.no}</button></td>
                <td className={td}>{info.model}</td>
                <td className={td}>{info.year || "–"}</td>
                <td className={td}>{v.fitments}</td>
                <td className={td}>{v.fitments - 1}</td>
                {Array.from({ length: topN }, (_, k) => (
                  <td key={k} className={td}>{km(v.changes.find((c) => c[E.n] === k + 1)?.[E.life])}</td>
                ))}
                <td className={td}>{km(v.avgAfter)}</td>
                <td className={td}>{km(v.shortest)}</td>
                <td className={td}>{km(v.longest)}</td>
                <td className={td}>{km(v.totalKm)}</td>
                <td className={td}>{rs(v.totalAmt)}</td>
                <td className={td}>{rsKm(v.costPerKm)}</td>
                <td className={td}>{fmtDay(v.firstDay)}</td>
                <td className={td}>{fmtDay(v.lastDay)}</td>
              </tr>
            );
          })}
        </Table>
      </Panel>

      <Panel id="life-by-vehicle" title="Life by vehicle" sub="One row per vehicle, fitments side by side. Red = life of 0 or less (left out of averages). A source in brackets means the km was filled by the KM method.">
        <Table
          head={[
            "Branch", "Vehicle", "Vehicle model", "Model year",
            ...fits.flatMap((n) => {
              const o = ordinal(n).toLowerCase();
              return [...(n > 1 ? [`${o} branch`] : []), `${o} bill date`, `${o} km reading`, ...(n <= 2 ? [`${o} life`] : []), `${o} rate`, `${o} CPKM`];
            }),
          ]}
        >
          {s.byVehicle.slice(0, shown).map((v) => {
            const info = index.vehicles[v.veh];
            return (
              <tr key={v.veh}>
                <td className={td}>{br(v.branch)}</td>
                <td className={`${td} font-medium`}><button type="button" onClick={() => setLedgerVeh(v.veh)} className={linkBtn} title="Open this vehicle's ledger">{info.no}</button></td>
                <td className={td}>{info.model}</td>
                <td className={td}>{info.year || "–"}</td>
                {fits.flatMap((n) => {
                  const e = v.changes.find((c) => c[E.n] === n);
                  const w = (n > 1 ? 1 : 0) + 2 + (n <= 2 ? 1 : 0) + 2;
                  if (!e) return Array.from({ length: w }, (_, k) => <td key={`${n}-${k}`} className={td} />);
                  const bad = e[E.life] != null && e[E.life]! <= 0;
                  return [
                    ...(n > 1 ? [<td key={`${n}-b`} className={td}>{br(e[E.branch])}</td>] : []),
                    <td key={`${n}-d`} className={td}>{fmtDay(e[E.day])}</td>,
                    <td key={`${n}-k`} className={td}>{kmCell(e)}</td>,
                    ...(n <= 2 ? [<td key={`${n}-l`} className={`${td} ${bad ? "font-semibold text-bad" : ""}`}>{km(e[E.life])}</td>] : []),
                    <td key={`${n}-r`} className={td}>{rs(e[E.rate])}</td>,
                    <td key={`${n}-c`} className={td}>{rsKm(cpkm(e))}</td>,
                  ];
                })}
              </tr>
            );
          })}
        </Table>
        {s.byVehicle.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + 100)} className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
            Show more vehicles ({(s.byVehicle.length - shown).toLocaleString("en-IN")} left)
          </button>
        )}
      </Panel>


      <EarlyFailures s={s} index={index} onLedger={setLedgerVeh} />
    </>
  );
}
