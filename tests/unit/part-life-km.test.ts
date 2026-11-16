import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { buildKm, dayNumber, partLife, rejectBadReadings, truckRate } from "@/features/part-life/km";
import type { PartLifeIndex } from "@/features/part-life/types";

const t = (s: string) => dayNumber(new Date(`${s.replace(" ", "T")}Z`));

describe("KM engine (km_reading.py port)", () => {
  test("rule 1: a bill reading that passes the check is kept as booked", () => {
    const r = buildKm([{ t: t("2026-08-01"), bill: 100000 }, { t: t("2026-08-02"), bill: 100300 }], []);
    expect(r).toEqual({ km: [100000, 100300], label: ["BILL", "BILL"] });
  });

  test("rule 2: blank bill takes the same day's good reading", () => {
    const r = buildKm([{ t: t("2021-12-02 09:00"), bill: NaN }, { t: t("2021-12-02 15:00"), bill: 85839 }], []);
    expect(r.km[0]).toBe(85839);
    expect(r.label[0]).toBe("SAME-DAY");
  });

  test("rule 3: between two good readings (7736RJ14GH example, whole days)", () => {
    const r = buildKm(
      [{ t: t("2025-04-03"), bill: 541057 }, { t: t("2025-04-12"), bill: NaN }, { t: t("2025-05-30"), bill: 551945 }],
      [],
    );
    expect(r.km[1]).toBe(542776);
    expect(r.label[1]).toBe("ESTIMATED");
  });

  test("rule 4: only a reading before uses the truck rate", () => {
    const r = buildKm([{ t: t("2026-01-01"), bill: 300000 }, { t: t("2026-01-31"), bill: NaN }], []);
    expect(r.km[1]).toBe(300000 + 450 * 30); // one reading -> default 450 km/day
  });

  test("rule 5: only a reading after, never below 0", () => {
    const r = buildKm([{ t: t("2021-01-01"), bill: NaN }, { t: t("2021-01-11"), bill: 1000 }], []);
    expect(r.km[0]).toBe(0);
  });

  test("an impossible bill reading is rejected and corrected (2335RJ47GA shape)", () => {
    const r = buildKm(
      [{ t: t("2025-08-27"), bill: 313805 }, { t: t("2025-09-05"), bill: 1126641 }, { t: t("2025-11-01"), bill: 323328 }],
      [],
    );
    expect(r.label[1]).toBe("CORRECTED");
    expect(r.km[1]).toBe(315104); // whole days here; the real bill has a time of day
  });

  test("identical copies of a bad reading are removed together", () => {
    const keep = rejectBadReadings([1, 2, 2, 2, 3], [100, 9000, 9000, 9000, 300]);
    expect(keep).toEqual([true, false, false, false, true]);
  });

  test("truck rate falls back to 450 km/day", () => {
    expect(truckRate([10], [5000])).toBe(450);
    expect(truckRate([0, 100], [1000, 11000])).toBe(100);
  });

  test("part life: first life from 0, a GDS + JS double entry within 2 days counts once", () => {
    const changes = partLife([
      { t: 10.2, km: 50000, bill: NaN, rate: 1200, billNo: "GDS-25-26/08779" },
      { t: 11.5, km: 50000, bill: 50000, rate: 900, billNo: "JS/GID/GID/2024-2025/25429" },
      { t: 40.1, km: 80000, bill: 80000, rate: 1000, billNo: "JS/GID/GID/2024-2025/25500" },
    ]);
    // the JS line wins (it has a real km reading); the GDS line is the double entry
    expect(changes.map((c) => [c.line, c.n, c.life, c.days])).toEqual([[1, 1, 50000, NaN], [2, 2, 30000, 29]]);
    expect(changes[1].costPerKm).toBeCloseTo(1000 / 30000);
  });

  test("part life: other repeats are separate changes", () => {
    const changes = partLife([
      { t: 10.2, km: 50000, bill: 50000, rate: 900, billNo: "JS/GID/GID/2024-2025/1" },
      { t: 10.5, km: 50000, bill: 50000, rate: 900, billNo: "JS/GID/GID/2024-2025/2" },
      { t: 14.0, km: 51000, bill: NaN, rate: 900, billNo: "GDS-25-26/1" }, // 4 days after: not a pair
    ]);
    expect(changes.map((c) => c.n)).toEqual([1, 2, 3]);
  });
});

// The four agreed cases from km_reading.py, as the real import computed them.
const INDEX = path.resolve(__dirname, "../../data/part-life/index.json");
describe.skipIf(!existsSync(INDEX))("agreed test cases on the real data", () => {
  const index: PartLifeIndex = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, "utf8")) : null;
  for (const a of index?.agreedTests ?? []) {
    test(`${a.vehicle} ${a.when}`, () => {
      expect([a.gotKm, a.gotLabel]).toEqual([a.wantKm, a.wantLabel]);
    });
  }
});
