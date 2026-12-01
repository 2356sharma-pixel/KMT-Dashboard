import Link from "next/link";
import { change, type Series } from "./monthly";
import { InsightRotator } from "./InsightRotator";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mon = (ym: string) => MON[+ym.slice(5, 7) - 1];

export interface Insight {
  title: string; href: string; s: Series; fmt: (v: number) => string; axis?: (v: number) => string; foot: string; lowerIsBetter?: boolean;
}

/** One small card (the size of a dashboard card) that shows the month-by-month figures one at a time. */
export function InsightCard({ items }: { items: Insight[] }) {
  return (
    <section aria-label="Insights" className="flex min-w-0 flex-col gap-3 rounded-3xl border border-line bg-card p-4 shadow-[var(--shadow)]">
      <InsightRotator titles={items.map((i) => i.title)} panels={items.map((it) => <Panel key={it.title} {...it} />)} />
    </section>
  );
}

/** Title, latest full month with its change against the month before, the line, and a link to its dashboard. */
function Panel({ title, href, s, fmt, axis = fmt, foot, lowerIsBetter }: Insight) {
  const last = s.values.length - 1;
  if (last < 1) {
    return (
      <>
        <h3 className="text-[16px] font-semibold">{title}</h3>
        <p className="text-[13px] text-muted">Not enough full months yet.</p>
      </>
    );
  }
  const d = change(s);
  const tone = !lowerIsBetter || d === null || d === 0 ? "text-muted" : d < 0 ? "text-[var(--ok)]" : "text-bad";
  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="mr-1 text-[15px] font-semibold tracking-[-0.2px]">{title}</span>
        <b className="text-[22px] font-semibold tabular-nums tracking-[-0.5px]">{fmt(s.values[last])}</b>
        <span className="text-[12px] text-muted">
          {mon(s.months[last])}
          {d !== null && <span className={`ml-1.5 ${tone}`}>{d > 0 ? "↑" : d < 0 ? "↓" : ""} {Math.abs(d).toFixed(0)}% vs {mon(s.months[last - 1])}</span>}
        </span>
      </p>
      <Plot title={title} s={s} axis={axis} fmt={fmt} />
      <div className="mt-auto flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[12px] text-muted" title={foot}>{foot}</p>
        <Link href={href} className="flex-none text-[13px] font-semibold hover:underline">Open ›</Link>
      </div>
    </>
  );
}

/** Month-by-month line, zero-based so a small move looks small; the latest month is the dot. */
function Plot({ title, s, axis, fmt }: { title: string; s: Series; axis: (v: number) => string; fmt: (v: number) => string }) {
  const W = 360, H = 110, L = 36, R = 10, T = 8, B = 24, iw = W - L - R, ih = H - T - B;
  const max = Math.max(...s.values) * 1.15 || 1;
  const stepBase = Math.pow(10, Math.floor(Math.log10(max / 3)));
  const tick = Math.ceil(max / 3 / stepBase) * stepBase;
  const x = (i: number) => L + (i * iw) / (s.values.length - 1);
  const y = (v: number) => T + ih - (v / (tick * 3)) * ih;
  const pts = s.values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`);
  const last = s.values.length - 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, last ${s.months.length} months`} className="h-auto w-full text-[11px] [&_text]:fill-[var(--muted)]">
      {[0, 1, 2, 3].map((k) => (
        <g key={k}>
          <line x1={L} x2={W - R} y1={y(k * tick)} y2={y(k * tick)} stroke="var(--line)" />
          <text x={L - 6} y={y(k * tick) + 4} textAnchor="end">{axis(k * tick)}</text>
        </g>
      ))}
      {s.months.map((m, i) =>
        s.months.length > 6 && i % 2 && i !== last ? null : (
          <text key={m} x={x(i)} y={H - 4} textAnchor="middle">{mon(m)}</text>
        ),
      )}
      <path d={`M${pts.join("L")}`} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(s.values[last])} r={4} fill="var(--accent)" stroke="var(--card)" strokeWidth={2} />
      {/* every month: a column you can hover (or tap) for its exact figure */}
      {s.values.map((v, i) => (
        <g key={s.months[i]} className="group">
          <title>{`${mon(s.months[i])} ${s.months[i].slice(0, 4)}: ${fmt(v)}`}</title>
          <rect x={x(i) - iw / (2 * last)} y={T} width={iw / last} height={ih} fill="transparent" />
          <line x1={x(i)} x2={x(i)} y1={T} y2={T + ih} stroke="var(--line)" className="opacity-0 group-hover:opacity-100" />
          <circle cx={x(i)} cy={y(v)} r={i === last ? 4 : 2.5} fill="var(--accent)" className={i === last ? "" : "opacity-40 group-hover:opacity-100"} />
        </g>
      ))}
    </svg>
  );
}
