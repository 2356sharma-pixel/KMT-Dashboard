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
