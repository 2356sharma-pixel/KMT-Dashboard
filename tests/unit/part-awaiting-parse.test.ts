import { describe, expect, it } from "vitest";
import { parseHolds } from "@/features/part-awaiting/parse";

const HEAD = ["DATE ", "VEHICLE NO.", "VEHICLE MODEL ", "MODEL YEAR ", "OEM  ", "PARTS NAME ", "PARTS NO. ", "Fullfillment Date", "TIME TAKEN  (in days)"];

describe("parseHolds", () => {
  it("cleans names, reads serial and text dates, drops blank rows", () => {
    const rows = parseHolds([
      HEAD,
      [46078, "3723rj47ga", " SIGNA 4623.S  BS-IV (19)", "2020", "TATA  ", "\tRADIATOR  MAHINDRA", 208249200108, " 7/3/2026\n7/3/2026", 7],
      [null, null, null, null, null, null, null, null, null],
      [new Date("2026-03-01T00:00:00Z"), "2707RJ47GA", "BLAZO", "2019", "MAHINDRA", "BUMPER", "6115AAD00010N", "", ""],
    ]);
    expect(rows).toEqual([
      { d: "2026-02-25", v: "3723RJ47GA", m: "SIGNA 4623.S BS-IV (19)", y: 2020, o: "TATA", p: "RADIATOR MAHINDRA", n: "208249200108", f: "2026-03-07", t: 7 },
      { d: "2026-03-01", v: "2707RJ47GA", m: "BLAZO", y: 2019, o: "MAHINDRA", p: "BUMPER", n: "6115AAD00010N", f: "", t: null },
    ]);
  });

  it("fails clearly when the header is missing", () => {
    expect(() => parseHolds([["foo"]])).toThrow(/Header row not found/);
  });
});
