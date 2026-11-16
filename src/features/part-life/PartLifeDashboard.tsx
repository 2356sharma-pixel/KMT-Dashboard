"use client";

import { useEffect, useMemo, useState } from "react";
import { LABELS } from "./km";
import { dayOf, filterEvents, fmtDay, summarize } from "./stats";
import { E, type PartFile, type PartLifeIndex, type PartSummary } from "./types";

const km = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "–" : Math.round(x).toLocaleString("en-IN"));
const rs = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "–" : `₹${x.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const panel = "rounded-3xl bg-card p-4 shadow-[0_1px_2px_rgba(20,25,20,.04),0_12px_32px_rgba(20,25,20,.06)] sm:p-5";
const th = "whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-muted";
const td = "whitespace-nowrap px-3 py-2 text-sm tabular-nums";
const field = "min-h-11 w-full rounded-xl border border-line bg-card2 px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent";

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:-mx-5">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-line">{head.map((h) => <th key={h} className={th} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className={panel} aria-label={title}>
      <h2 className="text-base font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={panel}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function PartLifeDashboard() {
  const [index, setIndex] = useState<PartLifeIndex | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<PartSummary | null>(null);
  const [part, setPart] = useState<PartFile | null>(null);
  const [partError, setPartError] = useState<string | null>(null);
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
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

  useEffect(() => {
    if (!picked) return;
    setPart(null);
    setPartError(null);
    fetch(`/api/part-life/${picked.id}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Could not load this part.");
        setPart(j);
      })
      .catch((e: Error) => setPartError(e.message));
  }, [picked]);

  const matches = useMemo(() => {
    if (!index) return [];
    const q = query.trim().toLowerCase();
    const list = q ? index.parts.filter((p) => p.name.toLowerCase().includes(q) || p.partNo.includes(q)) : index.parts;
    return list.slice().sort((a, b) => b.changes - a.changes);
  }, [index, query]);

  // Filter choices come from the vehicles that actually have this part.
  const options = useMemo(() => {
    if (!index || !part) return { models: [], years: [], vehicles: [] };
    const vs = [...new Set(part.events.map((e) => e[E.veh]))].map((v) => index.vehicles[v]);
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
    return {
      models: uniq(vs.map((v) => v.model)),
      years: uniq(vs.filter((v) => !model || v.model === model).map((v) => v.year)),
      vehicles: uniq(vs.filter((v) => (!model || v.model === model) && (!year || v.year === year)).map((v) => v.no)),
    };
  }, [index, part, model, year]);

  const filters = { model, year, vehicle, from: from ? dayOf(from) : undefined, to: to ? dayOf(to) : undefined };
  const summary = useMemo(
    () => (index && part ? summarize(filterEvents(part.events, index.vehicles, filters), index.vehicles) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, part, model, year, vehicle, from, to],
  );

  const pickPart = (p: PartSummary) => {
    setPicked(p);
    setModel("");
    setYear("");
    setVehicle("");
    setFrom("");
    setTo("");
    setShown(50);
  };

  if (error) return <p className="p-6 text-sm text-muted" role="alert">{error}</p>;
  if (!index) return <p className="p-6 text-sm text-muted" role="status">Loading Part Life data…</p>;

  const excelHref = picked
    ? `/api/part-life/${picked.id}/excel?${new URLSearchParams(Object.entries({ model, year, vehicle, from, to }).filter(([, v]) => v)).toString()}`
    : "#";
  const split = Object.entries(index.kmSplit).map(([k, v]) => `${k} ${v.toLocaleString("en-IN")}`).join(" · ");

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 sm:p-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Part Life</h1>
          <p className="mt-1 text-sm text-muted">
            Spare issues {fmtDay(dayOf(index.from))} to {fmtDay(dayOf(index.to))} · Data updated{" "}
            {new Date(index.updatedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
          </p>
        </header>

        <Panel title="Choose a part" sub={`${index.parts.length.toLocaleString("en-IN")} parts. Averages in this list cover the whole fleet and every date; filters apply once a part is chosen.`}>
          <label className="block text-xs text-muted" htmlFor="part-search">Part name or part number</label>
          <input id="part-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. clutch plate or 272425200267" className={`${field} mt-1`} />
          <p className="mt-2 text-xs text-muted">{matches.length.toLocaleString("en-IN")} matching, most changed first</p>
          <div className="mt-2 max-h-96 overflow-y-auto">
            <Table head={["Part", "Part no.", "Vehicles", "Changes", "Avg first life (km)", "Avg life after change (km)", "Cost / km"]}>
              {matches.slice(0, 100).map((p) => (
                <tr key={p.id} className={picked?.id === p.id ? "bg-accent-soft" : "hover:bg-card2"}>
                  <td className={`${td} max-w-80 truncate`}>
                    <button type="button" onClick={() => pickPart(p)} className="w-full truncate text-left font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent" aria-pressed={picked?.id === p.id}>
                      {p.name}
                    </button>
                  </td>
                  <td className={td}>{p.partNo || "–"}</td>
                  <td className={td}>{p.vehicles.toLocaleString("en-IN")}</td>
                  <td className={td}>{p.changes.toLocaleString("en-IN")}</td>
                  <td className={td}>{km(p.avgFirst)}</td>
                  <td className={td}>{km(p.avgAfter)}</td>
                  <td className={td}>{rs(p.costPerKm)}</td>
                </tr>
              ))}
            </Table>
            {matches.length === 0 && <p className="py-4 text-sm text-muted">No part matches “{query}”. Try fewer letters or part of the number.</p>}
            {matches.length > 100 && <p className="py-2 text-xs text-muted">Showing the first 100. Type more to narrow the list.</p>}
          </div>
        </Panel>

        {picked && (
          <>
            <section className={`${panel} sticky top-0 z-10`} aria-label="Filters">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">{picked.name}</h2>
                <a href={excelHref} className={`inline-flex min-h-11 items-center rounded-full bg-fg px-4 text-sm font-medium text-card focus-visible:outline-2 focus-visible:outline-accent ${part ? "" : "pointer-events-none opacity-50"}`} aria-disabled={!part}>
                  Download Excel
                </a>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-6">
                <label className="text-xs text-muted">Vehicle model
                  <select value={model} onChange={(e) => { setModel(e.target.value); setYear(""); setVehicle(""); }} className={`${field} mt-1`}>
                    <option value="">All models</option>
                    {options.models.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </label>
                <label className="text-xs text-muted">Model year
                  <select value={year} onChange={(e) => { setYear(e.target.value); setVehicle(""); }} className={`${field} mt-1`}>
                    <option value="">All years</option>
                    {options.years.map((y) => <option key={y}>{y}</option>)}
                  </select>
                </label>
                <label className="text-xs text-muted">Vehicle no.
                  <input list="veh-list" value={vehicle} onChange={(e) => setVehicle(e.target.value.trim().toUpperCase())} placeholder="All vehicles" className={`${field} mt-1`} />
                  <datalist id="veh-list">{options.vehicles.map((v) => <option key={v} value={v} />)}</datalist>
                </label>
                <label className="text-xs text-muted">From
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${field} mt-1`} />
                </label>
                <label className="text-xs text-muted">To
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${field} mt-1`} />
                </label>
                <div className="flex items-end">
                  <button type="button" onClick={() => pickPart(picked)} className="min-h-11 w-full rounded-xl border border-line px-3 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
                    Clear filters
                  </button>
                </div>
              </div>
            </section>

            {partError && <p className="text-sm text-bad" role="alert">{partError}</p>}
            {!part && !partError && <p className="text-sm text-muted" role="status">Loading {picked.name}…</p>}

            {summary && summary.changes === 0 && (
              <p className={`${panel} text-sm text-muted`}>No changes of this part match these filters. Widen the date range or clear a filter.</p>
            )}

            {summary && summary.changes > 0 && (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
                  <Kpi label="Avg life after change" value={`${km(summary.avgAfter)} km`} note="Fitment 2 onwards" />
                  <Kpi label="Avg first life" value={`${km(summary.avgFirst)} km`} note="Counted from 0 km" />
                  <Kpi label="Cost per km" value={rs(summary.costPerKm)} note="Total amount ÷ km covered" />
                  <Kpi label="Vehicles" value={summary.vehicles.toLocaleString("en-IN")} />
                  <Kpi label="Changes" value={summary.changes.toLocaleString("en-IN")} />
                  <Kpi label="Flagged" value={summary.flagged.toLocaleString("en-IN")} note="Life ≤ 0 or no km; left out of averages" />
                </div>

                <Panel title="Fitment ladder" sub="Average life at each fitment. Share = vehicles reaching it out of vehicles with this part.">
                  <Table head={["Fitment", "Vehicles reaching it", "Average life (km)", "Total km covered", "Avg cost / km", "Share of fleet"]}>
                    {summary.fitments.map((f) => (
                      <tr key={f.fitment} className={f.fitment === "ALL" ? "font-semibold" : ""}>
                        <td className={td}>{f.fitment === "ALL" ? "All changes" : f.fitment}</td>
                        <td className={td}>{f.vehicles.toLocaleString("en-IN")}</td>
                        <td className={td}>{km(f.avgLife)}</td>
                        <td className={td}>{km(f.totalKm)}</td>
                        <td className={td}>{rs(f.costPerKm)}</td>
                        <td className={td}>{pct(f.share)}</td>
                      </tr>
                    ))}
                  </Table>
                </Panel>

                <Panel title="Model and model year average" sub="Life in km.">
                  <Table head={["Vehicle model", "Model year", "Vehicles", "Avg first life", "Avg life after change", "Changes counted", ...summary.fitments.slice(1, -1).map((f) => `Avg life at ${f.fitment}`)]}>
                    {summary.modelYear.map((m) => (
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

                <Panel title="Top 20 vehicles" sub="Most changes of this part.">
                  <Table head={["Vehicle", "Model", "Year", "Changes", "Lives (km)", "Avg after change", "Shortest", "Longest", "Total km", "Total amount", "Cost / km", "First bill", "Last bill"]}>
                    {summary.top20.map((v) => {
                      const info = index.vehicles[v.veh];
                      return (
                        <tr key={v.veh}>
                          <td className={`${td} font-medium`}>{info.no}</td>
                          <td className={td}>{info.model}</td>
                          <td className={td}>{info.year || "–"}</td>
                          <td className={td}>{v.changes.length}</td>
                          <td className={td}>{v.changes.map((c) => km(c[E.life])).join(", ")}</td>
                          <td className={td}>{km(v.avgAfter)}</td>
                          <td className={td}>{km(v.shortest)}</td>
                          <td className={td}>{km(v.longest)}</td>
                          <td className={td}>{km(v.totalKm)}</td>
                          <td className={td}>{rs(v.totalAmt)}</td>
                          <td className={td}>{rs(v.costPerKm)}</td>
                          <td className={td}>{fmtDay(v.firstDay)}</td>
                          <td className={td}>{fmtDay(v.lastDay)}</td>
                        </tr>
                      );
                    })}
                  </Table>
                </Panel>

                <Panel title="Life by vehicle" sub="Every change, oldest first. Red = life of 0 or less (left out of averages). KM source says how the km was found.">
                  <Table head={["Vehicle", "Model", "Year", "Change", "Bill date", "KM used", "KM source", "KM on bill", "Life (km)", "Days run", "Rate", "Cost / km"]}>
                    {summary.byVehicle.slice(0, shown).flatMap((v) => {
                      const info = index.vehicles[v.veh];
                      return v.changes.map((c) => (
                        <tr key={`${v.veh}-${c[E.n]}`}>
                          <td className={`${td} font-medium`}>{info.no}</td>
                          <td className={td}>{info.model}</td>
                          <td className={td}>{info.year || "–"}</td>
                          <td className={td}>{c[E.n]}</td>
                          <td className={td}>{fmtDay(c[E.day])}</td>
                          <td className={td}>{km(c[E.km])}</td>
                          <td className={td}>{LABELS[c[E.label]]}</td>
                          <td className={td}>{km(c[E.bill])}</td>
                          <td className={`${td} ${c[E.life] != null && c[E.life]! <= 0 ? "text-bad font-semibold" : ""}`}>{km(c[E.life])}</td>
                          <td className={td}>{c[E.days] ?? "–"}</td>
                          <td className={td}>{rs(c[E.rate])}</td>
                          <td className={td}>{rs(c[E.life] != null && c[E.life]! > 0 ? c[E.rate] / c[E.life]! : null)}</td>
                        </tr>
                      ));
                    })}
                  </Table>
                  {summary.byVehicle.length > shown && (
                    <button type="button" onClick={() => setShown((s) => s + 100)} className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
                      Show more vehicles ({(summary.byVehicle.length - shown).toLocaleString("en-IN")} left)
                    </button>
                  )}
                </Panel>
              </>
            )}
          </>
        )}

        <p className="pb-4 text-xs text-muted">KM source across all lines: {split}. Missing and impossible readings are filled with the agreed KM method (km_reading.py).</p>
      </div>
    </div>
  );
}
