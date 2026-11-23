import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ThemeButton } from "@/components/ThemeButton";
import { Kpi } from "@/components/ui";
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
      <div className="mx-auto flex max-w-[1760px] flex-col gap-[18px] p-3 sm:p-[18px]">
        <header className="relative isolate flex min-h-[170px] flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero1),var(--hero2))] p-5 text-hero-ink shadow-[var(--shadow)] sm:min-h-[210px] sm:p-7">
          <Truck />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[12.5px] font-medium opacity-80">K M Trans Logistics · Repair Store Gidhani</p>
              <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.5px] sm:text-[32px]">KM Trans Fleet Dashboard</h1>
            </div>
            <ThemeButton className={BADGE} />
          </div>
          <p className="max-w-[46ch] text-[13.5px] opacity-85">Every dashboard in one place: parts, vendors, vehicles on hold, orders and supervisors.</p>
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
    <svg viewBox="0 0 640 210" aria-hidden="true" className="pointer-events-none absolute -bottom-2 -right-6 -z-10 w-[85%] max-w-[640px] fill-current opacity-[0.16] sm:right-4 sm:w-[60%]">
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
  updated?: string;
  stats: Stat[] | null; // null = no data imported yet
}

/** Reads every dashboard's imported data on each visit, so the figures match the dashboards. */
async function Overview() {
  await connection();
  const [life, anc, hold, po, sup] = await Promise.all([loadPartLifeIndex(), loadAncillaryData(), loadHoldData(), loadPoData(), loadSupervisorData()]);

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

  const boards: Board[] = [
    {
      href: "/part-life",
      title: "Part Life",
      about: "How long each store part lasts on a vehicle, and its cost per km.",
      updated: life?.updatedAt,
      stats: life && [
        ["Parts tracked", n(life.parts.length)],
        ["Vehicles", n(life.vehicles.length)],
        ["Period", `${life.from.slice(0, 4)}–${life.to.slice(2, 4)}`],
      ],
    },
    {
      href: "/ancillary",
      title: "Ancillary Vendors",
      about: "Repair vendors scored on cost, turnaround, comebacks and rework.",
      updated: anc?.updatedAt,
      stats: anc && [
        ["Jobs", n(ancRecs.length)],
        ["Billed", lakh(ancBilled)],
        ["Vendors", n(new Set(ancRecs.map((r) => r.vendor)).size)],
      ],
    },
    {
      href: "/part-awaiting",
      title: "Vehicle Hold for Parts",
      about: "Vehicles that waited for a part, and how long the part took.",
      updated: hold?.updatedAt,
      stats: hold && [
        ["Part lines", n(holdRows.length)],
        ["Vehicles held", n(new Set(holdRows.map((r) => r.v)).size)],
        ["Avg days taken", holdTaken.length ? (holdTaken.reduce((s, r) => s + (r.t ?? 0), 0) / holdTaken.length).toFixed(2) : "–"],
      ],
    },
    {
      href: "/po",
      title: "PO Dashboard",
      about: "What to order, what is pending with suppliers, and parts holding vehicles.",
      updated: po?.updatedAt,
      stats: po && [
        ["Parts to order", n(toOrder)],
        ["Critical parts", n(critical)],
        ["Open PO lines", n(poParts.filter((p) => Number(p[16]) > 0).length)],
      ],
    },
    {
      href: "/supervisor",
      title: "Supervisor Performance",
      about: "Jobsheets, turnaround time and pending work per supervisor.",
      updated: sup?.updatedAt,
      stats: sup && [
        ["Jobsheets", n(supJobs)],
        ["Avg TAT", tat(supTat)],
        ["Above 3 days", supJobs ? `${((supGt3 / supJobs) * 100).toFixed(1)}%` : "–"],
      ],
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

      <section aria-label="Dashboards" className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-3">
        {boards.map((b) => (
          <Link
            key={b.href}
            href={b.href}
            className="group flex flex-col gap-4 rounded-3xl border border-line bg-card p-5 shadow-[var(--shadow)] hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
          >
            <div>
              <h2 className="text-[17px] font-semibold">{b.title}</h2>
              <p className="mt-1 text-[13px] text-muted">{b.about}</p>
            </div>
            {b.stats ? (
              <dl className="grid grid-cols-3 gap-2.5">
                {b.stats.map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-2xl bg-card2 px-3 py-2.5">
                    <dt className="text-[11.5px] text-muted">{label}</dt>
                    <dd className="mt-0.5 truncate text-[17px] font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="rounded-2xl bg-card2 px-3 py-2.5 text-[13px] text-muted">No data imported yet.</p>
            )}
            <div className="mt-auto flex items-center justify-between text-[12.5px]">
              <span className="text-muted">{b.updated ? `Data updated ${day(b.updated)}` : ""}</span>
              <span className="font-medium text-accent-text group-hover:underline">Open dashboard →</span>
            </div>
          </Link>
        ))}
      </section>
    </>
  );
}
