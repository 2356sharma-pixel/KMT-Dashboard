import { dayOf, type Filters } from "./stats";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Filters from URL query (?model=a&model=b&year=&vehicle=&from=yyyy-mm-dd&to=yyyy-mm-dd). Throws on a malformed date. */
export function filtersFromQuery(q: URLSearchParams): Filters {
  const date = (k: string) => {
    const v = q.get(k);
    if (!v) return undefined;
    if (!ISO.test(v) || Number.isNaN(dayOf(v))) throw new Error(`"${k}" must be a date like 2026-01-31.`);
    return dayOf(v);
  };
  return {
    models: q.getAll("model").filter(Boolean),
    years: q.getAll("year").filter(Boolean),
    vehicles: q.getAll("vehicle").filter(Boolean),
    from: date("from"),
    to: date("to"),
  };
}
