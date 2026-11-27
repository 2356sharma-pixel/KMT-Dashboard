import { describe, expect, it } from "vitest";
import { byMonth, change, fullMonths } from "@/features/insights/monthly";

describe("insights monthly series", () => {
  const totals = { "2026-02": 5, "2026-03": 58, "2026-04": 69, "2026-11": 12 };

  it("drops a first month that started after the 1st and a running last month", () => {
    expect(fullMonths(totals, "2026-02-25", "2026-11-22")).toEqual({ months: ["2026-03", "2026-04"], values: [58, 69] });
  });

  it("keeps a first month that starts on the 1st and a last month that ends on its last day", () => {
    expect(fullMonths({ "2026-06": 3, "2026-10": 9 }, "2026-06-01", "2026-10-31").months).toEqual(["2026-06", "2026-10"]);
  });

  it("keeps only the latest months", () => {
    expect(fullMonths({ "2026-01": 1, "2026-02": 2, "2026-03": 3 }, "2026-01-01", "2026-03-31", 2).values).toEqual([2, 3]);
  });

  it("adds rows to their month and skips rows without a date", () => {
    const rows = [{ d: "2026-03-02", a: 10 }, { d: "2026-03-30", a: 5 }, { d: "", a: 99 }, { d: "2026-04-01", a: 1 }];
    expect(byMonth(rows, (r) => [r.d, r.a])).toEqual({ "2026-03": 15, "2026-04": 1 });
  });

  it("gives the change against the month before, or null", () => {
    expect(change({ months: ["a", "b"], values: [100, 83] })).toBeCloseTo(-17);
    expect(change({ months: ["a"], values: [5] })).toBeNull();
  });
});
