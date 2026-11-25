import { expect, test } from "vitest";
import { summarize } from "@/features/part-life/stats";
import type { Event } from "@/features/part-life/types";

// Vehicle 3602RJ47GA, CLUTCH PLATE 380 Dia, as imported: [veh, day, n, km, label, life, days, rate, amt, bill, branch]
const EVENTS = [
  [0, 18930, 1, 109674, 0, 109674, null, 5904.28, 5904.28, 109674, 0],
  [0, 19319, 2, 175552, 0, 65878, 389, 5643.75, 5643.75, 175552, 0],
  [0, 19552, 3, 210517, 0, 34965, 233, 4147, 4147, 210517, 0],
  [0, 19626, 4, 222796, 0, 12279, 74, 4147, 4147, 222796, 0],
  [0, 19714, 5, 236587, 0, 13791, 88, 4147, 4147, 236587, 0],
  [0, 20031, 6, 283231, 0, 46644, 317, 5547.23, 5547.23, 283231, 0],
  [0, 20263, 7, 329965, 0, 46734, 232, 5547.23, 5547.23, 329965, 0],
  [0, 20689, 8, 408611, 0, 78646, 426, 7638.14, 7638.14, 408611, 0],
] as unknown as Event[];

test("per-vehicle cost / km: cost and km both from the 2nd fitment (1st is the OEM part)", () => {
  const v = summarize(EVENTS, [{ no: "3602RJ47GA", model: "SIGNA 5523", year: "2020", branch: "GIDHANI" }]).byVehicle[0];
  expect(v.totalKm).toBe(298937);
  expect(v.totalAmt).toBeCloseTo(36817.35, 2);
  expect(v.costPerKm).toBeCloseTo(36817.35 / 298937, 6); // ₹0.123 per km
});

test("per-vehicle cost includes a change whose km reading was wrong (life 0); its km is not counted", () => {
  const ev = [
    [0, 100, 1, 50000, 0, 50000, null, 1000, 1000, 50000, 0],
    [0, 200, 2, 90000, 0, 40000, 100, 1200, 1200, 90000, 0],
    [0, 250, 3, 90000, 3, 0, 50, 1300, 1300, 80000, 0], // bill km went backwards, clamped: life 0
    [0, 300, 4, 130000, 0, 40000, 50, 1500, 1500, 130000, 0],
  ] as unknown as Event[];
  const v = summarize(ev, [{ no: "X", model: "", year: "", branch: "" }]).byVehicle[0];
  expect(v.totalKm).toBe(80000);
  expect(v.totalAmt).toBe(4000); // 1200 + 1300 + 1500, not the OEM 1000
  expect(v.costPerKm).toBeCloseTo(4000 / 80000, 6);
});
