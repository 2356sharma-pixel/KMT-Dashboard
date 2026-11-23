import { describe, expect, it } from "vitest";
import { parseHoldWorkbook, parseHolds } from "@/features/part-awaiting/parse";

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

describe("parseHoldWorkbook", () => {
  it("reads every register sheet, fills model / year / OEM from the lookup sheets, works out days taken", () => {
    const { rows, sheets, filled } = parseHoldWorkbook([
      { name: "PART AWETING ", rows: [HEAD, [46078, "3723RJ47GA", "SIGNA 4623.S BS-IV (19)", "2020", "TATA", "RADIATOR", "111", 46080, 2]] },
      { name: "Sheet1", rows: [["DATE ", "VEHICLE NO.", "VEHICLE MODEL ", "PARTS NAME ", "PARTS NO. ", "Fullfillment Date", "TIME TAKEN  (in days)"], [new Date("2026-11-01T00:00:00Z"), "4522RJ47GA", null, "GASKET", "222", new Date("2026-11-03T00:00:00Z"), null], [new Date("2026-11-20T00:00:00Z"), "5977RJ47GA", null, "jumper cable", null, null, null]] },
      { name: "Sheet2", rows: [HEAD, [new Date("2026-04-17T00:00:00Z"), "3485RJ47GA", "SIGNA 5523 BS-IV (23)", "2020", "TATA", "BUMPER BRKT", null, new Date("2026-04-18T00:00:00Z"), 1]] },
      { name: "OEM SHEET", rows: [[], [null, "MODEL  ", "OEM  "], [null, "BLAZO 46 BS-IV (19)", "MAHINDRA  "], [null, "EICHER PRO 6055", "EICHER"]] },
      { name: "VEHICLE SHEET", rows: [["Registration No.", "Vehicle No.", "Year", "Model"], ["RJ47GA4522", "4522RJ47GA", "2019", "BLAZO 46 BS-IV (19)"], ["RJ47GA5977", "5977RJ47GA", "2024", "EICHER PRO 6055"]] },
    ]);
    expect(sheets).toEqual(["PART AWETING", "Sheet1", "Sheet2"]);
    expect(rows).toHaveLength(4);
    expect(rows[1]).toMatchObject({ v: "4522RJ47GA", m: "BLAZO 46 BS-IV (19)", y: 2019, o: "MAHINDRA", t: 2 });
    expect(rows[2]).toMatchObject({ v: "5977RJ47GA", m: "EICHER PRO 6055", o: "EICHER", f: "", t: null });
    expect(filled).toBe(2);
  });
});
