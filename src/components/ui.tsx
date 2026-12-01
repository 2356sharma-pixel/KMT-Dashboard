// Building blocks shared by the dashboard pages (styles from docs/DESIGN.md).
import { KmtEmblem } from "@/components/AppNav";

export const rs = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "–" : `₹${x.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
export const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

/** Navy page header with the KMT emblem; the same look as public/legacy/kmt-brand.css on the HTML dashboards. */
export function Hero({ id, className = "", children }: { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <header id={id} className={`relative isolate flex min-h-[132px] flex-wrap items-start justify-between gap-4 overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero1),var(--hero2))] p-5 text-hero-ink shadow-[var(--shadow)] sm:px-7 sm:py-[22px] ${className}`}>
      <KmtEmblem className="pointer-events-none absolute -bottom-3 right-3 -z-10 w-[60%] max-w-[380px] opacity-[0.16] sm:right-16 sm:w-[32%]" />
      {children}
    </header>
  );
}

export const panel = "pnl rounded-3xl border border-line bg-card p-4 shadow-[var(--shadow)] sm:p-5";
export const th = "whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-muted";
export const td = "whitespace-nowrap px-3 py-2 text-sm tabular-nums";
export const field = "min-h-11 w-full rounded-xl border border-line bg-card2 px-3 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent";
export const linkBtn = "w-full truncate text-left font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent";

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-line">{head.map((h) => <th key={h} className={th} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Panel({ title, sub, action, children, id }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={`${panel} scroll-mt-4`} aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Headline card in the Supervisor page's style; inside a `kpis` grid the second card is the highlighted one. */
export function Kpi({ label, value, note, icon }: { label: string; value: string; note?: string; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[22px] border border-line bg-card p-4 shadow-[var(--shadow)]">
      <p className="kpi-l flex items-center justify-between gap-1.5 text-[12.5px] text-muted">
        {label}
        {icon && (
          <svg viewBox="0 0 24 24" aria-hidden="true" className="kpi-ic size-8 flex-none rounded-full bg-card2 p-[7px] stroke-fg [fill:none] [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]">
            {icon}
          </svg>
        )}
      </p>
      <p className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.6px] tabular-nums sm:text-[27px]">{value}</p>
      {note && <p className="kpi-n mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

/** Horizontal bars, one series: value at the tip, hover/focus tooltip per bar. Rounded end, square at the baseline. */
export function BarChart({ title, sub, rows, unit = "km", format }: { title: string; sub?: string; rows: Array<{ label: string; value: number; tip: string }>; unit?: string; format?: (n: number) => string }) {
  const show = format ?? ((n: number) => `${Math.round(n).toLocaleString("en-IN")} ${unit}`);
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section className={panel} aria-label={title}>
      <h2 className="text-base font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nothing to chart for these filters.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {rows.map((r) => (
            <li key={r.label} className="group relative grid grid-cols-[minmax(6rem,11rem)_1fr] items-center gap-2 text-xs" tabIndex={0} aria-label={`${r.label}: ${show(r.value)}. ${r.tip}`}>
              <span className="truncate text-muted" title={r.label}>{r.label}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-5 rounded-r bg-accent transition-opacity group-hover:opacity-80 group-focus:opacity-80" style={{ width: `${Math.max((r.value / max) * 85, 0.5)}%` }} />
                <span className="shrink-0 tabular-nums text-fg">{format ? show(r.value) : Math.round(r.value).toLocaleString("en-IN")}</span>
              </span>
              <span role="tooltip" className="pointer-events-none absolute left-[min(11rem,40%)] top-full z-20 mt-1 hidden whitespace-nowrap rounded-xl border border-line bg-card px-3 py-2 text-xs text-fg shadow-[0_8px_24px_rgba(13,27,62,.18)] group-hover:block group-focus:block">
                <strong className="block tabular-nums">{show(r.value)}</strong>
                <span className="text-muted">{r.label} · {r.tip}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

