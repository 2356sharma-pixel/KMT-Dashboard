/** Month-by-month series for the Home "Insights" row. Every figure comes from the imported data; months are "YYYY-MM". */

export type Series = { months: string[]; values: number[] };

export const lastDayOf = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);

/**
 * Keep only full months: drop the first month when the data starts after its 1st (e.g. a register begun on 25 Feb)
 * and the last month unless the data runs to its last day. A partial month would show a fake rise or fall.
 */
export function fullMonths(totals: Record<string, number>, first: string, last: string, keep = 12): Series {
  const months = Object.keys(totals)
    .sort()
    .filter((m) => !(m === first.slice(0, 7) && first.slice(8, 10) !== "01"))
    .filter((m) => m < last.slice(0, 7) || (m === last.slice(0, 7) && last.slice(0, 10) === lastDayOf(m)))
    .slice(-keep);
  return { months, values: months.map((m) => totals[m]) };
}

/** Adds a value to its month: by(rows, r => [date, amount]). */
export function byMonth<T>(rows: T[], pick: (r: T) => [string | null | undefined, number] | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const p = pick(r);
    if (!p || !p[0]) continue;
    const m = p[0].slice(0, 7);
    out[m] = (out[m] ?? 0) + p[1];
  }
  return out;
}

/** Percent change from the month before the last; null when there is nothing to compare with. */
export const change = (s: Series) => {
  const [a, b] = s.values.slice(-2);
  return s.values.length > 1 && a ? ((b - a) / a) * 100 : null;
};
