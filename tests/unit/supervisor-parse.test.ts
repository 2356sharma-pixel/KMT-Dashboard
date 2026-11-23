import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { parseSupervisorFiles, percent, tatMinutes } from "@/features/supervisor/parse";
import type { SupervisorData } from "@/features/supervisor/types";

test("TAT text becomes minutes", () => {
  expect(tatMinutes("3 Days 0 : 33")).toBe(4353);
  expect(tatMinutes("2 Days 19 : 8")).toBe(4028);
  expect(() => tatMinutes("soon")).toThrow(/Unreadable TAT/);
});

test("percent text becomes a number", () => {
  expect(percent("28.01 %")).toBe(28.01);
  expect(() => percent("28.01")).toThrow(/Unreadable percentage/);
});

// Real company files live outside the repo (ADR-007); these tests skip where they are absent.
const DIR = path.resolve(__dirname, "../../../supervisor");
const find = (re: RegExp) => readdirSync(DIR).find((f) => re.test(f));
const haveData = existsSync(DIR) && !!find(/^master sheet.*\.xlsx$/i);

describe.skipIf(!haveData)("real supervisor files", () => {
  let data: SupervisorData;
  // The original dashboard's embedded figures (Jan–Sep), already checked by the user.
  let original: { monthly: SupervisorData["monthly"]; combined: SupervisorData["combined"]; veh: SupervisorData["veh"] };

  beforeAll(async () => {
    const read = (re: RegExp) => readFileSync(path.join(DIR, find(re)!));
    data = await parseSupervisorFiles({
      master: read(/^master sheet.*\.xlsx$/i),
      combined: read(/^combined report.*\.xlsx$/i),
      register: read(/^jobsheet register.*\.xlsx$/i),
      vehicleListing: read(/^vehicle listing.*\.xlsx$/i),
    });
    const line = readFileSync(path.join(DIR, find(/\.html$/i)!), "utf8").split("\n").find((l) => l.startsWith("const DATA = "))!;
    original = JSON.parse(line.slice(line.indexOf("{"), line.lastIndexOf("}") + 1));
  }, 120_000);

  test("master sheet has every month block from January", () => {
    expect(data.months.slice(0, 10)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"]);
    expect(data.year).toBe(2026);
  });

  test("Jan–Sep monthly figures equal the original dashboard's", () => {
    // The original dashboard renamed Sandeep Kumar (GDNI) to Manish Jha (GDNI); the files say Sandeep Kumar (ADR-010).
    const fileName = (n: string) => (n === "Manish Jha (GDNI)" ? "Sandeep Kumar (GDNI)" : n);
    for (const [name, byMonth] of Object.entries(original.monthly)) {
      for (const [mon, row] of Object.entries(byMonth)) {
        expect(data.monthly[fileName(name)]?.[mon], `${name} ${mon}`).toEqual({ ...row, name: fileName(name) });
      }
    }
  });

  // ORM pending and breakdowns are snapshots that differ between report runs, and the excluded
  // names are left out of the dashboard; the page's data check lists those differences instead.
  // Known difference in the source reports themselves: the combined report has one more Sandeep Kumar jobsheet
  // (149 vs 150, and it took over 3 days), shown on the page's data check; any other difference is a counting bug.
  const KNOWN = ["Sandeep Kumar (GDNI) jobs", "Sandeep Kumar (GDNI) gt3"];
  test("jobsheet counts add up to the combined report for shown supervisors", () => {
    const excluded = ["Upendra Singh (Gidhani)"];
    const diffs: string[] = [];
    for (const [name, total] of Object.entries(data.combined)) {
      if (excluded.includes(name)) continue;
      for (const k of ["jobs", "red", "gt3"] as const) {
        const sum = Object.values(data.monthly[name] ?? {}).reduce((a, r) => a + r[k], 0);
        if (sum !== total[k]) diffs.push(`${name} ${k}`);
      }
    }
    expect(diffs).toEqual(KNOWN);
  });

  test("Jan–Sep vehicle model/year rows equal the original dashboard's", () => {
    const key = (r: SupervisorData["veh"][number]) => r.slice(0, 4).join("|");
    const shown = new Set(original.veh.map((r) => r[0]));
    const mine = new Map(data.veh.filter((r) => r[1] < 9 && shown.has(r[0])).map((r) => [key(r), r]));
    expect(mine.size).toBe(original.veh.length);
    for (const r of original.veh) {
      const m = mine.get(key(r));
      expect(m, key(r)).toBeDefined();
      expect([m![4], m![5]]).toEqual([r[4], r[5]]);
      expect(Math.abs(m![6] - r[6])).toBeLessThan(0.01 * r[4] + 0.01);
    }
  });

  test("October vehicle rows are included", () => {
    expect(data.veh.some((r) => r[1] === 9)).toBe(true);
  });
});
