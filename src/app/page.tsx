import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ThemeButton } from "@/components/ThemeButton";
import { Kpi } from "@/components/ui";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { currentUser } from "@/lib/auth";
import { loadAncillaryData } from "@/services/ancillaryStore";
import { loadHoldData } from "@/services/partAwaitingStore";
import { loadPartLifeIndex } from "@/services/partLifeStore";
import { loadPoData } from "@/services/poStore";
import { loadSupervisorData } from "@/services/supervisorStore";

const BADGE = "inline-flex items-center gap-[9px] rounded-full border border-line bg-card px-4 py-2.5 text-[13px] text-fg shadow-[var(--shadow)]";
const n = (x: number) => x.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "");
// short rupees for the small boxes: ₹47.7 L, ₹1.2 Cr
const lakh = (x: number) => (x >= 1e7 ? `₹${(x / 1e7).toFixed(1)} Cr` : x >= 1e5 ? `₹${(x / 1e5).toFixed(1)} L` : `₹${n(x)}`);
const tat = (min: number) => `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h`;

export default function Home() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[1760px] flex-col gap-3.5 p-3 sm:p-4">
        <header className="relative isolate flex min-h-[140px] items-start justify-between gap-4 overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero1),var(--hero2))] p-5 text-hero-ink shadow-[var(--shadow)] sm:min-h-[150px] sm:px-7 sm:py-6">
          <Truck />
          <div>
            <p className="text-[12.5px] font-medium opacity-80">K M Trans Logistics · Repair Store Gidhani</p>
            <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.6px] sm:text-[36px]">KM Trans Fleet Dashboard</h1>
            <p className="mt-2 max-w-[44ch] text-[13.5px] opacity-85">Every dashboard in one place: parts, vendors, vehicles on hold, orders and supervisors.</p>
          </div>
          <ThemeButton className={BADGE} />
        </header>
        <Suspense fallback={<p className="px-1.5 text-sm text-muted">Loading the latest figures…</p>}>
          <Overview />
        </Suspense>
      </div>
    </div>
  );
}

/** Tractor-trailer drawn in the banner's text colour, faded behind the title (no image file needed). */
function Truck() {
  return (
    <svg viewBox="0 0 640 210" aria-hidden="true" className="pointer-events-none absolute -bottom-1 -right-6 -z-10 w-[85%] max-w-[420px] fill-current opacity-[0.18] sm:right-16 sm:w-[40%]">
      {/* trailer with ribs */}
      <rect x="10" y="22" width="392" height="122" rx="8" />
      <g className="fill-[var(--hero2)]" opacity="0.55">
        {[60, 110, 160, 210, 260, 310, 360].map((x) => (
          <rect key={x} x={x} y="34" width="6" height="98" rx="3" />
        ))}
      </g>
      {/* cab, window, bumper */}
      <path d="M412 144V64q0-20 20-20h78q20 0 34 18l36 46q10 12 10 26v10z" />
      <path className="fill-[var(--hero2)]" opacity="0.6" d="M492 58h20q10 0 17 9l24 33h-61z" />
      <rect x="560" y="124" width="40" height="12" rx="4" />
      {/* chassis and wheels */}
      <rect x="10" y="144" width="596" height="12" rx="5" />
      {[60, 118, 300, 356, 456, 548].map((x) => (
        <g key={x}>
          <circle cx={x} cy="166" r="24" />
          <circle cx={x} cy="166" r="9" className="fill-[var(--hero2)]" opacity="0.7" />
        </g>
      ))}
      {/* road */}
      {[0, 90, 180, 270, 360, 450, 540].map((x) => (
        <rect key={x} x={x} y="200" width="54" height="5" rx="2.5" />
      ))}
    </svg>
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
const Live = ({ on }: { on: boolean }) => (
  <span className={`inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-[11.5px] font-semibold ${on ? "bg-card2 text-fg" : "bg-card2 text-muted"}`}>
    {on ? "✓ Live" : "No data"}
  </span>
);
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
        <p className="mt-0.5 text-[12.5px] text-muted">{b.about}</p>
      </div>
      {children ??
        (b.stats ? (
          <dl className="grid grid-cols-3 gap-3 rounded-2xl bg-card2 px-4 py-3">
            {b.stats.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
                <dt className="mt-0.5 text-[11.5px] leading-snug text-muted">{label}</dt>
                <dd className="truncate text-[20px] font-semibold tabular-nums tracking-[-0.4px]">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-2xl bg-card2 px-4 py-3.5 text-[13px] text-muted">No data imported yet. Run this dashboard&apos;s import.</p>
        ))}
      <div className="mt-auto flex flex-col gap-1">
        <span className="text-[11.5px] text-muted">{sourceLine(b)}</span>
        <span className="text-[13px] font-semibold group-hover:underline">Open ›</span>
      </div>
    </Link>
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
      <p className="text-[11.5px] text-muted">30 days before: {t.show(t.before)}</p>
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

  return (
    <>
      <section aria-label="Headline figures" className="kpis grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Vehicles on hold now" value={po ? n(onHold) : "–"} note="Waiting for a part (PO Dashboard)" />
        <Kpi label="Parts to order" value={po ? n(toOrder) : "–"} note="Stock below the next 15 days" />
        <Kpi label="Critical parts" value={po ? n(critical) : "–"} note="Moving, with zero or negative stock" />
        <Kpi label="Jobsheets above 3 days" value={supJobs ? `${((supGt3 / supJobs) * 100).toFixed(1)}%` : "–"} note={supJobs ? `${n(supGt3)} of ${n(supJobs)} jobsheets` : "No supervisor data"} />
        <Kpi label="Ancillary repairs billed" value={anc ? `₹${n(ancBilled)}` : "–"} note={anc ? `${n(ancRecs.length)} jobs` : "No ancillary data"} />
      </section>

      <section aria-label="Dashboards" className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        <Card b={lifeBoard} />
        <Card b={holdBoard} wide>
          {holdTiles.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-[11.5px] text-muted">Last 30 days (to {day(`${lastHold}T00:00:00`)}), compared with the 30 days before</p>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {holdTiles.map((t) => (
                  <TrendTile key={t.label} t={t} />
                ))}
              </div>
              <p className="rounded-xl bg-card2 px-3 py-1.5 text-[11.5px] text-muted">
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
              <span className="rounded-full bg-card px-2.5 py-1 text-[11.5px] font-semibold text-accent-text">Admin</span>
            </div>
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.2px]">Update data</h2>
              <p className="mt-1 text-[13px] text-muted">Upload new Excel files, or refresh a dashboard after changing its folder on this PC. Shows who updated what.</p>
            </div>
            <span className="text-[13.5px] font-semibold group-hover:underline">Open ›</span>
          </Link>
        )}
      </section>
    </>
  );
}
