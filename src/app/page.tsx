import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { KmtEmblem } from "@/components/AppNav";
import { ThemeButton } from "@/components/ThemeButton";
import { ICONS } from "@/components/icons";
import { Hero } from "@/components/ui";
import { type Insight, InsightCard } from "@/features/insights/InsightCard";
import { byMonth, fullMonths, lastDayOf, type Series } from "@/features/insights/monthly";
import { Landing } from "@/features/landing/Landing";
import { LoginIntro } from "@/features/landing/LoginIntro";
import { StackMotion } from "@/features/landing/StackMotion";
import { redirect } from "next/navigation";
import { ScrollToHash } from "@/components/ScrollToHash";
import { currentAdmin } from "@/lib/admin";
import { CLOUD } from "@/services/cloudUpdate";
import { currentUser } from "@/lib/auth";
import { loadAncillaryData } from "@/services/ancillaryStore";
import { loadDemandData } from "@/services/demandStore";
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
    <>
    {/* brand intro right after sign-in; outside the scroll box, whose containment would trap a fixed overlay */}
    <LoginIntro />
    {/* data-scroll + size container: the landing pins itself in this scroll box and sizes itself to it (cqh) */}
    <div data-scroll className="h-full snap-y snap-proximity overflow-y-auto overflow-x-hidden [container-type:size]">
      <Landing />
      <Suspense fallback={<p className="p-4 text-sm text-muted">Loading the latest figures…</p>}>
        <Overview />
      </Suspense>
    </div>
    </>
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
  trend?: { label: string; s: Series }; // monthly bars on the stack card's navy panel
  hue: string; // the dashboard's own colour on Home (icon tile, card tint, links)
}
// one colour per dashboard; mid-tone so they read on both the light and the dark card
const HUE = { life: "#2f6fe4", hold: "#d9822b", anc: "#0f9b8e", po: "#d64561", demand: "#0891b2", sup: "#5b5bd6" };
const tint = (pct: number) => `color-mix(in srgb, var(--hue) calc(${pct}% * var(--tb, 1)), var(--card))`; // --tb: stronger on dark

/** How old each dashboard's data is: green up to a week, amber up to a month, red after that. */
function Freshness({ boards, now }: { boards: Board[]; now: number }) {
  return (
    <ul aria-label="Data freshness" className="mt-4 flex flex-wrap gap-2">
      {boards.map((b) => {
        const days = b.updated ? Math.floor((now - Date.parse(b.updated)) / 86400000) : null;
        const dot = days == null ? "bg-white/40" : days <= 7 ? "bg-[#4ade80]" : days <= 30 ? "bg-[#fbbf24]" : "bg-[#f87171]";
        return (
          <li key={b.href}>
            <Link href={b.href} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[12px] hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">
              <i className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
              {b.title.replace(" for Parts", "").replace(" Dashboard", "")}
              <span className="opacity-70">{days == null ? "no data" : days === 0 ? "today" : `${days}d ago`}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Headline figure that opens the dashboard it comes from, in that dashboard's colour. */
function KpiLink({ href, hue, icon, label, value, note, alert }: { href: string; hue: string; icon: React.ReactNode; label: string; value: string; note: string; alert?: boolean }) {
  return (
    <Link
      href={href}
      style={{ "--hue": hue, background: `linear-gradient(160deg, ${tint(12)}, var(--card) 60%)` } as React.CSSProperties}
      className="group min-w-0 hued rounded-[22px] border p-4 shadow-[var(--shadow)] transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[var(--hue)] focus-visible:outline-2 focus-visible:outline-accent"
    >
      <p className="flex items-start justify-between gap-2 text-[12.5px] text-muted">
        {label}
        <IconTile>{icon}</IconTile>
      </p>
      <p className={`mt-1 text-[22px] font-semibold leading-tight tracking-[-0.6px] tabular-nums sm:text-[27px] ${alert ? "text-bad" : ""}`}>{value}</p>
      <p className="mt-0.5 flex items-center justify-between gap-2 text-xs text-muted">
        {note}
        <span aria-hidden="true" className="font-semibold text-[color-mix(in_srgb,var(--hue)_70%,var(--fg))] opacity-0 transition-opacity group-hover:opacity-100">›</span>
      </p>
    </Link>
  );
}

/** Last 12 months as mini bars; the latest month is solid. */
function MiniBars({ label, s }: { label: string; s: Series }) {
  const max = Math.max(...s.values, 0);
  if (s.values.length < 2 || !max) return null;
  return (
    <figure className="mt-auto">
      <div className="flex h-11 items-end gap-1.5" aria-hidden="true">
        {s.values.map((v, i) => (
          <span key={s.months[i]} title={`${s.months[i]}: ${v.toFixed(0)}`} style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
            className={`max-w-3.5 flex-1 rounded-[3px] bg-[#8fb0ff] ${i === s.values.length - 1 ? "opacity-100" : "opacity-35"}`} />
        ))}
      </div>
      <figcaption className="mt-1.5 text-[12px] opacity-70">{label} · last {s.values.length} months</figcaption>
    </figure>
  );
}

const IconTile = ({ children }: { children: React.ReactNode }) => (
  // inherits --hue from the card or tile it sits in; the brand navy when there is none
  <span className="grid size-9 flex-none place-items-center rounded-xl bg-[var(--hue,var(--accent))] text-white" aria-hidden="true">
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
      style={{ "--hue": b.hue, background: `linear-gradient(180deg, ${tint(10)}, var(--card) 140px)` } as React.CSSProperties}
      className={`group hued flex flex-col gap-3 rounded-3xl border p-4 shadow-[var(--shadow)] transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[var(--hue)] focus-visible:outline-2 focus-visible:outline-accent ${wide ? "md:col-span-2" : ""}`}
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
          <dl style={{ background: tint(8) }} className="grid grid-cols-3 gap-3 rounded-2xl px-4 py-3">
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
        <span className="text-[13px] font-semibold text-[color-mix(in_srgb,var(--hue)_70%,var(--fg))] group-hover:underline">Open dashboard ›</span>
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
    <section aria-label="Your dashboards" className="relative isolate mx-auto -mt-[100cqh] max-w-[1040px] px-3 pt-[8cqh] sm:px-4">
      {/* navy backdrop, same colour as the landing it comes out of, with a faint grid */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-[100cqw] -translate-x-1/2 overflow-hidden bg-[#0a1430]">
        <KmtEmblem className="absolute left-1/2 top-[1cqh] w-[min(80%,760px)] -translate-x-1/2 text-white opacity-[0.07]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_85%)]" />
      </div>
      <h2 className="mb-6 px-1 text-center text-[28px] font-semibold tracking-[-0.6px] text-white sm:text-[40px]">
        {["", "One", "Two", "Three", "Four", "Five", "Six"][boards.length]} dashboards. <span className="text-[#8fb0ff]">One place.</span>
      </h2>
      {/* the spacer after the cards gives the last one room to settle before the pile scrolls away */}
      <StackMotion step={STACK_STEP} labels={boards.map((b) => b.title)} className="after:block after:h-[55cqh]">
      {boards.map((b, i) => {
        const [lead, ...rest] = b.stats ?? [];
        return (
          <article
            key={b.href}
            style={{ top: `calc(9cqh + ${i * STACK_STEP}px)`, "--hue": b.hue } as React.CSSProperties}
            className="sticky mb-8 grid min-h-[min(330px,56cqh)] origin-top overflow-hidden rounded-3xl border border-line bg-card shadow-[0_-8px_28px_rgba(0,0,0,.35)] will-change-transform md:grid-cols-[2fr_3fr]"
          >
            {/* left: navy panel with the headline figure */}
            <div className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-[linear-gradient(135deg,var(--hero1),var(--hero2))] p-6 text-hero-ink">
              <KmtEmblem className="pointer-events-none absolute right-5 top-6 -z-10 w-40 opacity-[0.14]" />
              <span className="text-[44px] font-semibold leading-none tracking-[-1px] opacity-70">{String(i + 1).padStart(2, "0")}</span>
              {b.trend && <MiniBars {...b.trend} />}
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
  const now = new Date().getTime(); // after connection(): read per request, not at build time
  // the proxy checks the cookie; this also checks the account still exists (removed or re-passworded = signed out)
  if (!(await currentUser())) redirect("/login");
  const [life, anc, hold, po, dem, supAll, admin] = await Promise.all([loadPartLifeIndex(), loadAncillaryData(), loadHoldData(), loadPoData(), loadDemandData(), loadSupervisorData(), currentAdmin()]);
  const sup = admin ? supAll : null; // Supervisor Performance is admin-only (ADR-049): guests see no supervisor figures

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

  // issue value per month (only parts issued to vehicles), from the Demand dashboard's data
  const demValue = (dem?.months ?? []).map((_, i) => (dem?.parts ?? []).reduce((s, p) => s + (Number(p[`v${String(i + 1).padStart(2, "0")}`]) || 0), 0));
  const many = (src?: string[]) => (!src?.length ? undefined : src.length > 1 ? `${src.length} source files` : src[0]);
  const lifeBoard: Board = {
    href: "/part-life", title: "Part Life", icon: ICONS.life, hue: HUE.life,
    about: "How long each store part lasts on a vehicle, and its cost per km.",
    updated: life?.updatedAt, source: many(life?.sources),
    stats: life && [["parts tracked", n(life.parts.length)], ["vehicles", n(life.vehicles.length)], ["years of data", `${life.from.slice(0, 4)}–${life.to.slice(2, 4)}`]],
  };
  const holdBoard: Board = {
    href: "/part-awaiting", title: "Vehicle Hold for Parts", icon: ICONS.hold, hue: HUE.hold,
    about: "Vehicles that waited for a part, and how long the part took.",
    updated: hold?.updatedAt, source: hold?.source,
    stats: hold && [["total parts awaited", n(holdRows.length)], ["vehicles held", n(new Set(holdRows.map((r) => r.v)).size)], ["avg days taken", holdTaken.length ? (holdTaken.reduce((s, r) => s + (r.t ?? 0), 0) / holdTaken.length).toFixed(2) : "–"]],
  };
  const boards: Board[] = [
    {
      href: "/ancillary", title: "Ancillary Vendors", icon: ICONS.anc, hue: HUE.anc,
      about: "Repair vendors scored on cost, turnaround, comebacks and rework.",
      updated: anc?.updatedAt, source: many(anc?.sources),
      stats: anc && [["jobs", n(ancRecs.length)], ["billed", lakh(ancBilled)], ["vendors", n(new Set(ancRecs.map((r) => r.vendor)).size)]],
    },
    {
      href: "/po", title: "PO Dashboard", icon: ICONS.po, hue: HUE.po,
      about: "What to order, what is pending with suppliers, and parts holding vehicles.",
      updated: po?.updatedAt, source: many(po?.sources),
      stats: po && [["parts to order", n(toOrder)], ["critical parts", n(critical)], ["open PO lines", n(poParts.filter((p) => Number(p[16]) > 0).length)]],
    },
    {
      href: "/demand", title: "Parts Demand", icon: ICONS.demand, hue: HUE.demand,
      about: "Which parts vehicles are using more or less, month by month.",
      updated: dem?.updatedAt, source: many(dem?.sources),
      stats: dem && [["parts issued", n(dem.parts.length)], ["issue value", lakh(demValue.reduce((s, v) => s + v, 0))], ["vehicles", n(dem.vparts.length)]],
    },
    {
      href: "/supervisor", title: "Supervisor Performance", icon: ICONS.sup, hue: HUE.sup,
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
  holdBoard.trend = { label: "Vehicles held per month", s: heldS };
  boards[0].trend = { label: "Billed per month", s: billedS };
  boards.find((b) => b.href === "/supervisor")!.trend = { label: "Jobsheets per month", s: jobsS };
  if (dem) boards.find((b) => b.href === "/demand")!.trend = { label: "Issue value per month", s: fullMonths(Object.fromEntries(dem.months.map((m, i) => [m, demValue[i]])), dem.from, dem.to) };
  // what this account may open: everything for admins, everything but Supervisor Performance for the guest (ADR-049)
  const mine = (b: Board) => admin || b.href !== "/supervisor";
  const shown = [lifeBoard, holdBoard, ...boards].filter(mine);

  return (
    <>
      <DashboardStack boards={shown} />
      {/* snap point: stopping near the end of the stack lands on a whole overview, not half a card / cut banner */}
      {/* the Home button (/#overview) lands on the headline below, past the landing and the dashboard stack */}
      <ScrollToHash id="overview" />
      <div id="overview" className="relative isolate mx-auto flex max-w-[1760px] snap-start flex-col gap-3.5 p-3 sm:p-4">
        <div className="relative isolate flex flex-col gap-3.5">
        {/* navy band carrying on from the dashboard stack above; the headline figures overlap its lower edge */}
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 -top-4 bottom-[52px] -z-10 w-[100cqw] -translate-x-1/2 bg-[#0a1430]" />
        <Hero className="border border-white/10">
          <div>
            <p className="text-[13px] font-medium opacity-80">K M Trans Logistics · Repair Store Gidhani</p>
            <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.6px] sm:text-[36px]">KM Trans Fleet Dashboard</h1>
            <p className="mt-2 max-w-[60ch] text-[14px] opacity-85">Every dashboard in one place: parts, vendors, vehicles on hold{admin ? ", orders and supervisors" : " and orders"}.</p>
          </div>
          <ThemeButton className={BADGE} />
          <div className="basis-full">
            <p className="text-[12px] font-medium opacity-70">Data freshness</p>
            <Freshness boards={shown} now={now} />
          </div>
        </Hero>
      <section aria-label="Headline figures" className={`grid grid-cols-2 gap-3 ${admin ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <KpiLink href="/po" hue={HUE.hold} icon={ICONS.hold} label="Vehicles on hold now" value={po ? n(onHold) : "–"} note="Waiting for a part (PO Dashboard)" />
        <KpiLink href="/po" hue={HUE.po} icon={ICONS.po} label="Parts to order" value={po ? n(toOrder) : "–"} note="Stock below the next 15 days" />
        <KpiLink href="/po" hue="#c2410c" icon={<><path d="M12 3l9.5 16.5h-19z" /><path d="M12 10v4M12 17h.01" /></>} label="Critical parts" value={po ? n(critical) : "–"} note="Moving, with zero or negative stock" alert={critical > 0} />
        {admin && <KpiLink href="/supervisor" hue={HUE.sup} icon={ICONS.sup} label="Jobsheets above 3 days" value={supJobs ? `${((supGt3 / supJobs) * 100).toFixed(1)}%` : "–"} note={supJobs ? `${n(supGt3)} of ${n(supJobs)} jobsheets` : "No supervisor data"} />}
        <KpiLink href="/ancillary" hue={HUE.anc} icon={ICONS.anc} label="Ancillary repairs billed" value={anc ? `₹${n(ancBilled)}` : "–"} note={anc ? `${n(ancRecs.length)} jobs` : "No ancillary data"} />
      </section>
        </div>


      <section aria-label="Dashboards" className="grid grid-flow-row-dense gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        <InsightCard
          items={([
            { title: "Vehicles held for parts", href: "/part-awaiting", s: heldS, fmt: n, lowerIsBetter: true,
              foot: `Different vehicles that waited for a part, by the month the wait started${holdDates.length ? ` · data to ${day(holdDates.at(-1)!)}` : ""}` },
            { title: "Jobsheets per month", href: "/supervisor", s: jobsS, fmt: n, foot: "All supervisors, same exclusion as the dashboard" },
            { title: "Average turnaround", href: "/supervisor", s: tatS, fmt: (v) => `${v.toFixed(2)} days`, axis: (v) => v.toFixed(1), lowerIsBetter: true, foot: "Weighted by jobsheets · 3-day standard" },
            { title: "Ancillary repairs billed", href: "/ancillary", s: billedS, fmt: lakh, axis: (v) => `${(v / 1e5).toFixed(0)} L`, lowerIsBetter: true, foot: `By in-date${ancDates.length ? ` · data to ${day(ancDates.at(-1)!)}` : ""}` },
            { title: "Average time to fulfil a part", href: "/part-awaiting", s: takenS, fmt: (v) => `${v.toFixed(2)} days`, axis: (v) => v.toFixed(1), lowerIsBetter: true,
              foot: `Days from hold to part received, by the month the wait started${holdDates.length ? ` · data to ${day(holdDates.at(-1)!)}` : ""}` },
          ] satisfies Insight[]).filter((it) => admin || it.href !== "/supervisor")}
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
        {boards.filter(mine).map((b) => (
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
              <p className="mt-1 text-[13px] text-muted">
                {CLOUD
                  ? "Upload new Excel files and refresh a dashboard. Shows who updated what."
                  : "Upload new Excel files, or refresh a dashboard after changing its folder on this PC. Shows who updated what."}
              </p>
            </div>
            <span className="text-[14px] font-semibold group-hover:underline">Open ›</span>
          </Link>
        )}
      </section>
      </div>
    </>
  );
}
