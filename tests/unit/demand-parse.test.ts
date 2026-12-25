import { describe, expect, it } from "vitest";
import { buildDemandData, registerPeriod } from "@/features/demand/parse";

const OH = ["Ref No", null, "Ref Date", "Office", "Particulars", "JobSheet No.", null, null, "Store", "Inward MRN", "Item Code", "Item Name", null, "Make", "Job Group", null, "Inward Qty", "Rate", "Total Amount"];
const line = (d: string, veh: string, code: string, name: string, jg: string, q: number, amt: number) =>
  ["R/1", null, new Date(d), "GIDHANI", veh, "", null, null, "STORE", null, code, name, null, "", jg, null, q, amt / q, amt];
const out = [[null, "Form Date: 01/09/26  , To Date:  30/11/26"], OH,
  line("2026-09-05", "0001RJ14GA", "P1", "PART A", "Brake", 2, 200),
  line("2026-11-02", "0001RJ14GA", "P1", "PART A", "Brake", 1, 150),
  line("2026-11-03", "0002RJ14GA", "GeneralGeneral 00075", "BOLT", "General", 4, 40),
  line("2026-11-04", "GIDHANI WORKSHOP EXP", "P1", "PART A", "Brake", 9, 900), // not a vehicle: left out
];
const VH = ["Office", "Vehicle No.", "Registration No.", "Registration Date", null, "Owner", null, "Purchase Date", "Purchase Amt.", "Engine No.", null, "Chassis No.", "Model", null, "Year", "Gross Wt.", null, "UnLoaded Wt.", "Vehicle Type", null, "Sold Date"];
const veh = [VH, ["GIDHANI", "0001RJ14GA", "RJ14GA0001", null, null, "", null, null, 0, "", null, "", "SIGNA 5530", null, "2023", 0, null, 0, "T1", null, new Date("2026-05-04")],
  ["GIDHANI", "0002RJ14GA", "RJ14GA0002", null, null, "", null, null, 0, "", null, "", "SIGNA 5530", null, "2023", 0, null, 0, "T1", null, null]];

describe("parts demand data", () => {
  it("reads the register period", () => expect(registerPeriod(out)).toEqual(["2026-09-01", "2026-11-30"]));
  it("counts only lines issued to listed vehicles, by month, priced at value ÷ qty", () => {
    const d = buildDemandData(out, veh);
    expect(d.months).toEqual(["2026-09", "2026-10", "2026-11"]);
    const a = d.parts.find((p) => p.part === "PART A")!;
    expect([a.q01, a.v01, a.q03, a.v03, a.price, a.jg]).toEqual([2, 200, 1, 150, 116.67, "Brake"]);
    expect(d.parts.find((p) => p.part === "BOLT")!.code).toBe("General 00075");
    expect(d.models).toEqual([{ name: "SIGNA 5530 · bought 2023", veh: 2 }]);
    const v1 = d.vparts.find((v) => v.k === "0001RJ14GA")!;
    expect([v1.reg, v1.sold, v1.it]).toEqual(["RJ14GA0001", "04-May-2026", [[0, 1, 2, 200, 3, 1, 150]]]);
    expect(d.pmodels[0]).toEqual({ k: "PART A|P1", d: [[0, 1, 2, 3, 1]] });
  });
});
