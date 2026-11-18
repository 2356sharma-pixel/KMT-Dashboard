"use client";

import { useEffect, useMemo, useState } from "react";
import { MultiSelect } from "@/components/MultiSelect";
import { BarChart, field, Kpi, Panel, pct, rs, Table, td, uniq } from "@/components/ui";
import { type AncFilters, dmy, filterJobs, monthLabel, summarize } from "./stats";
import { type AncillaryData, type Job, PLACEHOLDER_MAX, REPEAT_DAYS } from "./types";

const jobsText = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "job" : "jobs"}`;
const days = (x: number | null) => (x == null ? "–" : `${x.toFixed(1)} days`);
const KINDS: Array<[AncFilters["kind"], string]> = [["ALL", "All"], ["ITEM", "Ancillary items"], ["INJECTOR", "Injectors"]];
const EMPTY: AncFilters = { kind: "ALL", items: [], vendors: [], supervisors: [], models: [], years: [], vehicles: [], from: "", to: "" };

export function AncillaryDashboard() {
  const [data, setData] = useState<AncillaryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState<AncFilters>(EMPTY);
  const [shown, setShown] = useState(100);
  const set = <K extends keyof AncFilters>(k: K) => (v: AncFilters[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setShown(100);
  };

  useEffect(() => {
    fetch("/api/ancillary", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "The server could not provide the ancillary data.");
        setData(j);
      })
      .catch((e: Error) => setError(e.message === "Failed to fetch" ? "Could not load the ancillary data. Check your connection and refresh the page." : e.message));
  }, []);

  // filter choices come from the jobs of the chosen kind
  const opts = useMemo(() => {
    const js = (data?.jobs ?? []).filter((j) => f.kind === "ALL" || j.kind === f.kind);
    const col = (k: keyof Job) => uniq(js.map((j) => String(j[k] ?? "")).filter(Boolean));
    return { items: col("item"), vendors: col("vendor"), supervisors: col("supervisor"), models: col("model"), years: col("year"), vehicles: col("vehicle") };
  }, [data, f.kind]);

  const idx = useMemo(() => (data ? filterJobs(data.jobs, f) : []), [data, f]);
  const s = useMemo(() => (data ? summarize(data.jobs, idx) : null), [data, idx]);

  if (error) return <p className="p-6 text-sm text-muted" role="alert">{error}</p>;
  if (!data || !s) return <p className="p-6 text-sm text-muted" role="status">Loading ancillary data…</p>;

  const anyFilter = JSON.stringify(f) !== JSON.stringify(EMPTY);
  const dates = data.jobs.map((j) => j.inDate).filter(Boolean).sort();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 sm:p-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Ancillary Vendors</h1>
          <p className="mt-1 text-sm text-muted">
            Outside repair of ancillary units and injectors · {data.jobs.length.toLocaleString("en-IN")} jobs, in-dates {dmy(dates[0])} to {dmy(dates.at(-1) ?? "")} · Data updated{" "}
            {new Date(data.updatedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
          </p>
        </header>

        <section className={`rounded-3xl bg-card p-4 shadow-[0_1px_2px_rgba(20,25,20,.04),0_12px_32px_rgba(20,25,20,.06)] sm:p-5 z-20 lg:sticky lg:top-0`} aria-label="Filters">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Filters</h2>
              <div role="radiogroup" aria-label="Job type" className="flex rounded-full bg-card2 p-1">
                {KINDS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={f.kind === k}
                    onClick={() => setF({ ...EMPTY, kind: k, from: f.from, to: f.to })}
                    className={`min-h-9 rounded-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-accent ${f.kind === k ? "bg-fg font-medium text-card" : "text-muted hover:text-fg"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {anyFilter && (
              <button type="button" onClick={() => { setF(EMPTY); setShown(100); }} className="min-h-11 rounded-xl px-3 text-sm text-accent-text hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
                Clear all
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <MultiSelect label="Item" options={opts.items} selected={f.items} onChange={set("items")} />
            <MultiSelect label="Vendor" options={opts.vendors} selected={f.vendors} onChange={set("vendors")} />
            <MultiSelect label="Supervisor" options={opts.supervisors} selected={f.supervisors} onChange={set("supervisors")} />
            <MultiSelect label="Vehicle model" options={opts.models} selected={f.models} onChange={set("models")} />
            <MultiSelect label="Model year" options={opts.years} selected={f.years} onChange={set("years")} />
            <MultiSelect label="Vehicle no." options={opts.vehicles} selected={f.vehicles} onChange={set("vehicles")} />
            <label className="text-xs text-muted">From (in date)
              <input type="date" value={f.from} onChange={(e) => set("from")(e.target.value)} className={`${field} mt-1`} />
            </label>
            <label className="text-xs text-muted">To (in date)
              <input type="date" value={f.to} onChange={(e) => set("to")(e.target.value)} className={`${field} mt-1`} />
            </label>
          </div>
        </section>

        {s.jobs === 0 ? (
          <Panel title="No jobs">
            <p className="text-sm text-muted">No jobs match these filters. Widen the dates or clear a filter.</p>
          </Panel>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <Kpi label="Jobs" value={s.jobs.toLocaleString("en-IN")} />
              <Kpi label="Total amount" value={rs(s.total)} />
              <Kpi label="Avg cost per job" value={rs(s.avgCost)} note={`Jobs over ₹${PLACEHOLDER_MAX}`} />
              <Kpi label="Avg lead time" value={days(s.avgLead)} note="In date to completion" />
              <Kpi label="Repeat jobs" value={s.repeats.toLocaleString("en-IN")} note={`${pct(s.repeatPct)} of jobs`} />
              <Kpi label="Vendors" value={String(s.vendors.length)} />
            </div>

            <Panel
              title="Vendor scorecard"
              sub={`Came back = the unit (serial no.; injectors: the vehicle) was sent again within ${REPEAT_DAYS} days of this vendor's job, or the next job says REPEAT. It counts against the vendor who did the earlier job. Avg cost leaves out ₹${PLACEHOLDER_MAX}-or-less placeholder amounts.`}
            >
              <Table head={["Vendor", "Jobs", "Share", "Total amount", "Avg cost per job", "Avg lead time", "Came back", "Came back %"]}>
                {s.vendors.map((v) => (
                  <tr key={v.vendor}>
                    <td className={`${td} font-medium`}>{v.vendor}</td>
                    <td className={td}>{v.jobs.toLocaleString("en-IN")}</td>
                    <td className={td}>{pct(v.share)}</td>
                    <td className={td}>{rs(v.total)}</td>
                    <td className={td}>{rs(v.avgCost)}</td>
                    <td className={td}>{days(v.avgLead)}</td>
                    <td className={td}>{v.cameBack}</td>
                    <td className={`${td} font-semibold`}>{pct(v.cameBackPct)}</td>
                  </tr>
                ))}
              </Table>
            </Panel>

            <Panel title="Item × vendor" sub="Jobs, then average cost per job and average lead time, for each item at each vendor.">
              <Table head={["Item", "Jobs", ...s.vendorNames]}>
                {s.itemVendor.map((r) => (
                  <tr key={r.item}>
                    <td className={`${td} font-medium`}>{r.item}</td>
                    <td className={td}>{r.jobs}</td>
                    {r.cells.map((c, i) => (
                      <td key={i} className={td}>
                        {c ? (
                          <>
                            <span className="block font-medium">{jobsText(c.jobs)}</span>
                            <span className="block text-xs text-muted">{rs(c.avgCost)} · {days(c.avgLead)}</span>
                          </>
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </Table>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-3">
              <BarChart
                title="Issues"
                sub="Jobs per reported issue; a job can have more than one."
                rows={s.issues.map((x) => ({ label: x.issue, value: x.jobs, tip: `${pct(x.jobs / s.jobs)} of jobs` }))}
                format={jobsText}
              />
              <BarChart
                title="Jobs per month"
                sub="By in date."
                rows={s.months.map((m) => ({ label: monthLabel(m.month), value: m.jobs, tip: rs(m.amount) }))}
                format={jobsText}
              />
              <BarChart
                title="Amount per month"
                sub="By in date."
                rows={s.months.map((m) => ({ label: monthLabel(m.month), value: m.amount, tip: jobsText(m.jobs) }))}
                format={(n) => rs(n)}
              />
            </div>

            <Panel title={`Repeat jobs: ${s.repeats.toLocaleString("en-IN")}`} sub="Each repeat with the earlier job on the same unit (serial no.; injectors: the vehicle), newest first.">
              {s.repeatList.length === 0 ? (
                <p className="text-sm text-muted">No repeat jobs for these filters.</p>
              ) : (
                <div className="max-h-[32rem] overflow-y-auto">
                  <Table head={["Item", "Serial / injectors", "Vehicle", "Earlier job", "Earlier vendor", "Earlier issue", "Repeat in date", "Repeat vendor", "Repeat issue", "Days between"]}>
                    {s.repeatList.map((i) => {
                      const j = data.jobs[i];
                      const p = j.repeat && j.repeat.of >= 0 ? data.jobs[j.repeat.of] : null;
                      return (
                        <tr key={i}>
                          <td className={td}>{j.item}</td>
                          <td className={td}>{j.serial || "–"}</td>
                          <td className={`${td} font-medium`}>{j.vehicle}</td>
                          <td className={td}>{p ? `${dmy(p.inDate)} → ${dmy(p.doneDate)}` : "not in file"}</td>
                          <td className={td}>{p?.vendor ?? "–"}</td>
                          <td className={td}>{p?.issue || "–"}</td>
                          <td className={td}>{dmy(j.inDate)}</td>
                          <td className={td}>{j.vendor}</td>
                          <td className={td}>{j.issue || "–"}</td>
                          <td className={td}>{j.repeat?.days ?? "–"}</td>
                        </tr>
                      );
                    })}
                  </Table>
                </div>
              )}
            </Panel>

            <Panel title={`All jobs: ${s.jobs.toLocaleString("en-IN")}`} sub={`Newest first. Amounts of ₹${PLACEHOLDER_MAX} or less are shown in grey and left out of cost averages.`}>
              <div className="max-h-[40rem] overflow-y-auto">
                <Table head={["In date", "Completion", "Lead time", "Item", "Serial / injectors", "Vendor", "Job no.", "Vehicle", "Model", "Year", "Amount", "Issue", "Supervisor", "Repeat"]}>
                  {idx
                    .slice()
                    .sort((a, b) => data.jobs[b].inDate.localeCompare(data.jobs[a].inDate) || b - a)
                    .slice(0, shown)
                    .map((i) => {
                      const j = data.jobs[i];
                      return (
                        <tr key={i}>
                          <td className={td}>{dmy(j.inDate)}</td>
                          <td className={td}>{dmy(j.doneDate)}</td>
                          <td className={td}>{j.leadDays ?? "–"}</td>
                          <td className={td}>{j.item}</td>
                          <td className={td}>{j.serial || "–"}</td>
                          <td className={td}>{j.vendor}</td>
                          <td className={td}>{j.jobNo || "–"}</td>
                          <td className={`${td} font-medium`}>{j.vehicle}</td>
                          <td className={td}>{j.model || "–"}</td>
                          <td className={td}>{j.year || "–"}</td>
                          <td className={`${td} ${j.costCounted ? "" : "text-muted"}`}>{rs(j.amount)}</td>
                          <td className={td}>{j.issue || "–"}</td>
                          <td className={td}>{j.supervisor || "–"}</td>
                          <td className={td}>{j.repeat ? "Yes" : ""}</td>
                        </tr>
                      );
                    })}
                </Table>
              </div>
              {s.jobs > shown && (
                <button type="button" onClick={() => setShown((n) => n + 200)} className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
                  Show more ({(s.jobs - shown).toLocaleString("en-IN")} left)
                </button>
              )}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}
