import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { KmtEmblem } from "@/components/AppNav";
import { ThemeButton } from "@/components/ThemeButton";
import { Kpi } from "@/components/ui";
import { InsightCard } from "@/features/insights/InsightCard";
import { byMonth, fullMonths, lastDayOf } from "@/features/insights/monthly";
import { Landing } from "@/features/landing/Landing";
import { StackMotion } from "@/features/landing/StackMotion";
import { redirect } from "next/navigation";
import { ScrollToHash } from "@/components/ScrollToHash";
import { currentAdmin } from "@/lib/admin";
import { currentUser } from "@/lib/auth";
import { loadAncillaryData } from "@/services/ancillaryStore";
import { loadHoldData } from "@/services/partAwaitingStore";
import { loadPartLifeIndex } from "@/services/partLifeStore";
import { loadPoData } from "@/services/poStore";
import { loadSupervisorData } from "@/services/supervisorStore";

const BADGE = "inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-[13px] text-fg shadow-[var(--shadow)]";
const n = (x: number) => x.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "");
// short rupees for the small boxes: ₹47.7 L, ₹1.2 Cr
const lakh = (x: number) => (x >= 1e7 ? `₹${(x / 1e7).toFixed(1)} Cr` : x >= 1e5 ? `₹${(x / 1e5).toFixed(1)} L` : `₹${n(x)}`);
const tat = (min: number) => `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h`;

export default function Home() {
  return (
    // data-scroll + size container: the landing pins itself in this scroll box and sizes itself to it (cqh)
    <div data-scroll className="h-full snap-y snap-proximity overflow-y-auto [container-type:size]">
      <Landing />
      <Suspense fallback={<p className="p-4 text-sm text-muted">Loading the latest figures…</p>}>
        <Overview />
      </Suspense>
    </div>
  );
}

type Stat = [label: string, value: string];
interface Board {
  href: string;
  title: string;
  about: string;
  icon: React.ReactNode;
  updated?: string;
  source?: string;
  stats: Stat[] | null; // null = no data imported yet
}

const ICONS = {
  life: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  anc: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />,
  hold: <><path d="M3 16V8h11v8M14 11h4l3 3v2h-7" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></>,
  po: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  sup: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><path d="M16 5a3.4 3.4 0 010 6.6M18 14.8c2 .7 3.2 2.5 3.5 5.2" /></>,
};
const IconTile = ({ children }: { children: React.ReactNode }) => (
  <span className="grid size-9 flex-none place-items-center rounded-xl bg-accent text-ink-text" aria-hidden="true">
    <svg viewBox="0 0 24 24" className="size-[18px] [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">{children}</svg>
  </span>
);
// only a missing import is worth a note; "Live" on every card was noise (unslop review)
const Live = ({ on }: { on: boolean }) => (on ? null : <span className="text-[12px] text-muted">No data</span>);
const sourceLine = (b: Board) => [b.source, b.updated && `updated ${day(b.updated)}`].filter(Boolean).join(" · ");

/** One module card, laid out like the overview design reference. */
function Card({ b, wide, children }: { b: Board; wide?: boolean; children?: React.ReactNode }) {
  return (
    <Link
      href={b.href}
      className={`group flex flex-col gap-3 rounded-3xl border border-line bg-card p-4 shadow-[var(--shadow)] hover:border-accent focus-visible:outline-2 focus-visible:outline-accent ${wide ? "md:col-span-2" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <IconTile>{b.icon}</IconTile>
        <Live on={!!b.stats} />
      </div>
      <div>
        <h2 className="text-[18px] font-semibold tracking-[-0.2px]">{b.title}</h2>
        <p className="mt-0.5 text-[13px] text-muted">{b.about}</p>
      </div>
      {children ??
        (b.stats ? (
          <dl className="grid grid-cols-3 gap-3 rounded-2xl bg-card2 px-4 py-3">
            {b.stats.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
                <dt className="mt-0.5 text-[12px] leading-snug text-muted">{label}</dt>
                <dd className="truncate text-[20px] font-semibold tabular-nums tracking-[-0.4px]">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-2xl bg-card2 px-4 py-3.5 text-[13px] text-muted">No data imported yet. Run this dashboard&apos;s import.</p>
        ))}
      <div className="mt-auto flex flex-col gap-1">
        <span className="text-[12px] text-muted">{sourceLine(b)}</span>
        <span className="text-[13px] font-semibold group-hover:underline">Open ›</span>
      </div>
    </Link>
  );
}

/**
 * The five dashboards as cards that stack on each other while scrolling (like the website's fleet cards),
 * between the landing zoom and the overview. Pure CSS sticky inside Home's scroll box; same figures as the cards below.
 */
const STACK_STEP = 22; // px each stacked card sits below the one before
function DashboardStack({ boards }: { boards: Board[] }) {
  return (
    <section aria-label="Your dashboards" className="relative mx-auto -mt-[100cqh] max-w-[1040px] px-3 pt-[8cqh] sm:px-4">
      <h2 className="mb-6 px-1 text-center text-[28px] font-semibold tracking-[-0.6px] sm:text-[40px]">
        Five dashboards. <span className="text-accent-text">One place.</span>
      </h2>
      {/* the spacer after the cards gives the last one room to settle before the pile scrolls away */}
      <StackMotion step={STACK_STEP} className="after:block after:h-[55cqh]">
      {boards.map((b, i) => {
        const [lead, ...rest] = b.stats ?? [];
        return (
          <article
            key={b.href}
            style={{ top: `calc(9cqh + ${i * STACK_STEP}px)` }}
            className="sticky mb-8 grid min-h-[min(330px,56cqh)] origin-top overflow-hidden rounded-3xl border border-line bg-card shadow-[0_-8px_24px_rgba(0,0,0,.08)] will-change-transform md:grid-cols-[2fr_3fr]"
          >
            {/* left: navy panel with the headline figure */}
            <div className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-[linear-gradient(135deg,var(--hero1),var(--hero2))] p-6 text-hero-ink">
              <span className="text-[44px] font-semibold leading-none tracking-[-1px] opacity-70">{String(i + 1).padStart(2, "0")}</span>
              {lead ? (
                <div>
                  <p className="text-[clamp(36px,4vw,52px)] font-semibold leading-none tracking-[-1.5px] tabular-nums">{lead[1]}</p>
                  <p className="mt-2 text-[14px] opacity-80">{lead[0]}</p>
                </div>
              ) : (
                <p className="text-[15px] opacity-80">No data imported yet</p>
              )}
            </div>
            {/* right: what it is, its figures, open it */}
            <div className="flex flex-col gap-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <IconTile>{b.icon}</IconTile>
                <Live on={!!b.stats} />
              </div>
              <div>
                <h3 className="text-[24px] font-semibold tracking-[-0.4px]">{b.title}</h3>
                <p className="mt-1 max-w-[52ch] text-[14px] text-muted">{b.about}</p>
              </div>
              {rest.length > 0 && (
                <dl className="grid grid-cols-2 gap-2.5">
                  {rest.map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse justify-end rounded-2xl border border-line bg-card2 px-4 py-3">
                      <dt className="text-[12px] text-muted">{label}</dt>
                      <dd className="text-[20px] font-semibold tabular-nums tracking-[-0.4px]">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
                <span className="text-[12px] text-muted">{sourceLine(b)}</span>
                <Link href={b.href} className="rounded-full bg-accent px-5 py-2.5 text-[14px] font-semibold text-ink-text hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  Open dashboard ›
                </Link>
              </div>
            </div>
          </article>
        );
      })}
      </StackMotion>
    </section>
  );
}

type Tile = { label: string; now: number; before: number; show: (x: number) => string; unit: "%" | "pts" };
/** Last 30 days against the 30 days before; lower is better for every hold figure. */
function TrendTile({ t }: { t: Tile }) {
  const diff = t.unit === "pts" ? t.now - t.before : t.before ? ((t.now - t.before) / t.before) * 100 : 0;
  const better = t.now <= t.before;
  return (
    <div className={`min-w-0 rounded-2xl border border-l-4 border-line bg-card px-3.5 py-2.5 ${better ? "border-l-accent" : "border-l-bad"}`}>
      <p className="text-[12px] text-muted">{t.label}</p>
      <p className="mt-0.5 text-[20px] font-semibold tabular-nums tracking-[-0.4px]">{t.show(t.now)}</p>
      <p className={`text-[12px] font-semibold ${better ? "text-accent-text" : "text-bad"}`}>
        {diff === 0 ? "no change" : `${diff > 0 ? "↑" : "↓"} ${Math.abs(diff).toFixed(0)}${t.unit === "pts" ? " pts" : "%"}`}
      </p>
      <p className="text-[12px] text-muted">30 days before: {t.show(t.before)}</p>
    </div>
  );
}

/** Reads every dashboard's imported data on each visit, so the figures match the dashboards. */
async function Overview() {
  await connection();
  // the proxy checks the cookie; this also checks the account still exists (removed or re-passworded = signed out)
  if (!(await currentUser())) redirect("/login");
  const [life, anc, hold, po, sup, admin] = await Promise.all([loadPartLifeIndex(), loadAncillaryData(), loadHoldData(), loadPoData(), loadSupervisorData(), currentAdmin()]);

  const poParts = po?.parts ?? [];
  const onHold = new Set((po?.held ?? []).map((h) => h[0])).size;
  const toOrder = poParts.filter((p) => Number(p[7]) > 0).length;
  const critical = poParts.filter((p) => p[2] === "CRITICAL").length;

  // same exclusion as the Supervisor dashboard (ADR-010)
  const supRows = sup ? Object.entries(sup.combined).filter(([name]) => name !== "Upendra Singh (Gidhani)").map(([, r]) => r) : [];
  const supJobs = supRows.reduce((s, r) => s + r.jobs, 0);
  const supGt3 = supRows.reduce((s, r) => s + r.gt3, 0);
  const supTat = supJobs ? supRows.reduce((s, r) => s + r.tat_min * r.jobs, 0) / supJobs : 0;

  const ancRecs = (anc?.recs ?? []).filter((r) => r.vendor !== "UNMAPPED");
  const ancBilled = ancRecs.reduce((s, r) => s + (r.amt ?? 0), 0);

  const holdRows = hold?.rows ?? [];
  const holdTaken = holdRows.filter((r) => r.t != null);
  // featured card: the 30 days up to the latest hold in the register, against the 30 days before
  const lastHold = holdRows.map((r) => r.d).sort().pop() ?? "";
  const back = (days: number) => new Date(Date.parse(lastHold) - days * 86400000).toISOString().slice(0, 10);
  const holdWindow = (from: string, to: string) => holdRows.filter((r) => r.d > from && r.d <= to);
  const holdFigures = (rows: typeof holdRows) => {
    const done = rows.filter((r) => r.t != null);
    return {
      vehicles: new Set(rows.map((r) => r.v)).size,
      lines: rows.length,
      avg: done.length ? done.reduce((s, r) => s + (r.t ?? 0), 0) / done.length : 0,
      slow: rows.length ? (rows.filter((r) => (r.t ?? 0) >= 3).length / rows.length) * 100 : 0,
    };
  };
  const hNow = lastHold ? holdFigures(holdWindow(back(30), lastHold)) : null;
  const hBefore = lastHold ? holdFigures(holdWindow(back(60), back(30))) : null;
  const holdTiles: Tile[] =
    hNow && hBefore
      ? [
          { label: "Vehicles held", now: hNow.vehicles, before: hBefore.vehicles, show: n, unit: "%" },
          { label: "Total parts awaited", now: hNow.lines, before: hBefore.lines, show: n, unit: "%" },
          { label: "Avg days taken", now: hNow.avg, before: hBefore.avg, show: (x) => x.toFixed(2), unit: "%" },
          { label: "Waits of 3+ days", now: hNow.slow, before: hBefore.slow, show: (x) => `${x.toFixed(1)}%`, unit: "pts" },
        ]
      : [];

  const many = (src?: string[]) => (!src?.length ? undefined : src.length > 1 ? `${src.length} source files` : src[0]);
  const lifeBoard: Board = {
    href: "/part-life", title: "Part Life", icon: ICONS.life,
    about: "How long each store part lasts on a vehicle, and its cost per km.",
    updated: life?.updatedAt, source: many(life?.sources),
    stats: life && [["parts tracked", n(life.parts.length)], ["vehicles", n(life.vehicles.length)], ["years of data", `${life.from.slice(0, 4)}–${life.to.slice(2, 4)}`]],
  };
  const holdBoard: Board = {
    href: "/part-awaiting", title: "Vehicle Hold for Parts", icon: ICONS.hold,
    about: "Vehicles that waited for a part, and how long the part took.",
    updated: hold?.updatedAt, source: hold?.source,
    stats: hold && [["total parts awaited", n(holdRows.length)], ["vehicles held", n(new Set(holdRows.map((r) => r.v)).size)], ["avg days taken", holdTaken.length ? (holdTaken.reduce((s, r) => s + (r.t ?? 0), 0) / holdTaken.length).toFixed(2) : "–"]],
  };
  const boards: Board[] = [
    {
      href: "/ancillary", title: "Ancillary Vendors", icon: ICONS.anc,
      about: "Repair vendors scored on cost, turnaround, comebacks and rework.",
      updated: anc?.updatedAt, source: many(anc?.sources),
      stats: anc && [["jobs", n(ancRecs.length)], ["billed", lakh(ancBilled)], ["vendors", n(new Set(ancRecs.map((r) => r.vendor)).size)]],
    },
    {
      href: "/po", title: "PO Dashboard", icon: ICONS.po,
      about: "What to order, what is pending with suppliers, and parts holding vehicles.",
      updated: po?.updatedAt, source: many(po?.sources),
      stats: po && [["parts to order", n(toOrder)], ["critical parts", n(critical)], ["open PO lines", n(poParts.filter((p) => Number(p[16]) > 0).length)]],
    },
    {
      href: "/supervisor", title: "Supervisor Performance", icon: ICONS.sup,
      about: "Jobsheets, turnaround time and pending work per supervisor.",
      updated: sup?.updatedAt, source: many(sup?.sources),
      stats: sup && [["jobsheets", n(supJobs)], ["avg TAT", tat(supTat)], ["above 3 days", supJobs ? `${((supGt3 / supJobs) * 100).toFixed(1)}%` : "–"]],
    },
  ];

  // ---- Insights: full months only, from the same imported data as the cards (ADR-035)
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const supYm = (m: string) => `${sup?.year}-${String(MON.indexOf(m) + 1).padStart(2, "0")}`;
  const supJobsBy: Record<string, number> = {}, supTatBy: Record<string, number> = {};
  for (const [name, months] of Object.entries(sup?.monthly ?? {})) {
    if (name === "Upendra Singh (Gidhani)") continue; // same exclusion as the Supervisor dashboard (ADR-010)
    for (const [m, r] of Object.entries(months)) {
      supJobsBy[supYm(m)] = (supJobsBy[supYm(m)] ?? 0) + r.jobs;
      supTatBy[supYm(m)] = (supTatBy[supYm(m)] ?? 0) + r.tat_min * r.jobs;
    }
  }
  const supMonths = Object.keys(supJobsBy).sort();
  // the monthly reports are whole months
  const jobsS = supMonths.length ? fullMonths(supJobsBy, `${supMonths[0]}-01`, lastDayOf(supMonths.at(-1)!)) : { months: [], values: [] };
  const tatS = { months: jobsS.months, values: jobsS.months.map((m) => supTatBy[m] / supJobsBy[m] / 1440) };
  const heldSets = new Map<string, Set<string>>();
  for (const r of holdRows) if (r.d) heldSets.set(r.d.slice(0, 7), (heldSets.get(r.d.slice(0, 7)) ?? new Set()).add(r.v));
  const holdDates = holdRows.map((r) => r.d).filter(Boolean).sort();
  const heldS = fullMonths(Object.fromEntries([...heldSets].map(([m, v]) => [m, v.size])), holdDates[0] ?? "", holdDates.at(-1) ?? "");
  const ancDates = ancRecs.map((r) => r.ind).filter(Boolean).sort() as string[];
  // amounts of Rs 10 or less are placeholders, left out of money as on the Ancillary dashboard (ADR-019)
  const billedS = fullMonths(byMonth(ancRecs, (r) => [r.ind, (r.amt ?? 0) > 10 ? (r.amt ?? 0) : 0]), ancDates[0] ?? "", ancDates.at(-1) ?? "");
  // average days a part took to arrive, by the month the wait started; only waits that have ended count
  const takenSum = byMonth(holdRows, (r) => (r.t != null ? [r.d, r.t] : null));
  const takenN = byMonth(holdRows, (r) => (r.t != null ? [r.d, 1] : null));
  const takenMonths = heldS.months.filter((m) => takenN[m]);
  const takenS = { months: takenMonths, values: takenMonths.map((m) => takenSum[m] / takenN[m]) };

  return (
    <>
      <DashboardStack boards={[lifeBoard, holdBoard, ...boards]} />
      {/* snap point: stopping near the end of the stack lands on a whole overview, not half a card / cut banner */}
      {/* the Home button (/#overview) lands on the headline below, past the landing and the dashboard stack */}
      <ScrollToHash id="overview" />
      <div id="overview" className="mx-auto flex max-w-[1760px] snap-start flex-col gap-3.5 p-3 sm:p-4">
        <header className="relative isolate flex min-h-[140px] items-start justify-between gap-4 overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero1),var(--hero2))] p-5 text-hero-ink shadow-[var(--shadow)] sm:min-h-[150px] sm:px-7 sm:py-6">
          <KmtEmblem className="pointer-events-none absolute -bottom-3 right-4 -z-10 w-[62%] max-w-[380px] opacity-[0.18] sm:right-16 sm:w-[32%]" />
          <div>
            <p className="text-[13px] font-medium opacity-80">K M Trans Logistics · Repair Store Gidhani</p>
            <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.6px] sm:text-[36px]">KM Trans Fleet Dashboard</h1>
            <p className="mt-2 max-w-[44ch] text-[14px] opacity-85">Every dashboard in one place: parts, vendors, vehicles on hold, orders and supervisors.</p>
          </div>
          <ThemeButton className={BADGE} />
        </header>
      <section aria-label="Headline figures" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Vehicles on hold now" value={po ? n(onHold) : "–"} note="Waiting for a part (PO Dashboard)" />
        <Kpi label="Parts to order" value={po ? n(toOrder) : "–"} note="Stock below the next 15 days" />
        <Kpi label="Critical parts" value={po ? n(critical) : "–"} note="Moving, with zero or negative stock" />
        <Kpi label="Jobsheets above 3 days" value={supJobs ? `${((supGt3 / supJobs) * 100).toFixed(1)}%` : "–"} note={supJobs ? `${n(supGt3)} of ${n(supJobs)} jobsheets` : "No supervisor data"} />
        <Kpi label="Ancillary repairs billed" value={anc ? `₹${n(ancBilled)}` : "–"} note={anc ? `${n(ancRecs.length)} jobs` : "No ancillary data"} />
      </section>


      <section aria-label="Dashboards" className="grid grid-flow-row-dense gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        <InsightCard
          items={[
            { title: "Vehicles held for parts", href: "/part-awaiting", s: heldS, fmt: n, lowerIsBetter: true,
              foot: `Different vehicles that waited for a part, by the month the wait started${holdDates.length ? ` · data to ${day(holdDates.at(-1)!)}` : ""}` },
            { title: "Jobsheets per month", href: "/supervisor", s: jobsS, fmt: n, foot: "All supervisors, same exclusion as the dashboard" },
            { title: "Average turnaround", href: "/supervisor", s: tatS, fmt: (v) => `${v.toFixed(2)} days`, axis: (v) => v.toFixed(1), lowerIsBetter: true, foot: "Weighted by jobsheets · 3-day standard" },
            { title: "Ancillary repairs billed", href: "/ancillary", s: billedS, fmt: lakh, axis: (v) => `${(v / 1e5).toFixed(0)} L`, lowerIsBetter: true, foot: `By in-date${ancDates.length ? ` · data to ${day(ancDates.at(-1)!)}` : ""}` },
            { title: "Average time to fulfil a part", href: "/part-awaiting", s: takenS, fmt: (v) => `${v.toFixed(2)} days`, axis: (v) => v.toFixed(1), lowerIsBetter: true,
              foot: `Days from hold to part received, by the month the wait started${holdDates.length ? ` · data to ${day(holdDates.at(-1)!)}` : ""}` },
          ]}
        />
        <Card b={lifeBoard} />
        <Card b={holdBoard} wide>
          {holdTiles.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-[12px] text-muted">Last 30 days (to {day(`${lastHold}T00:00:00`)}), compared with the 30 days before</p>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {holdTiles.map((t) => (
                  <TrendTile key={t.label} t={t} />
                ))}
              </div>
              <p className="rounded-xl bg-card2 px-3 py-1.5 text-[12px] text-muted">
                <b className="text-accent-text">Green</b> = lower than the 30 days before (better), <b className="text-bad">red</b> = higher. A 3+ day wait is a part that took 3 days or more.
              </p>
            </div>
          ) : undefined}
        </Card>
        {boards.map((b) => (
          <Card key={b.href} b={b} />
        ))}
        {admin && (
          <Link
            href="/update"
            className="group flex flex-col justify-between gap-4 rounded-3xl border border-dashed border-accent bg-accent-soft p-4 hover:bg-card focus-visible:outline-2 focus-visible:outline-accent"
          >
            <div className="flex items-start justify-between gap-3">
              <IconTile>
                <path d="M12 16V4M7 9l5-5 5 5" />
                <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
              </IconTile>
              <span className="rounded-full bg-card px-2.5 py-1 text-[12px] font-semibold text-accent-text">Admin</span>
            </div>
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.2px]">Update data</h2>
              <p className="mt-1 text-[13px] text-muted">Upload new Excel files, or refresh a dashboard after changing its folder on this PC. Shows who updated what.</p>
            </div>
            <span className="text-[14px] font-semibold group-hover:underline">Open ›</span>
          </Link>
        )}
      </section>
      </div>
    </>
  );
}
