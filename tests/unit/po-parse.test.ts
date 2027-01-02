import { describe, expect, it } from "vitest";
import { buildPoData, leadTimes, parseBackOrder } from "@/features/po/parse";

// ledger window ends 2026-11-21: 3-month usage from 2026-08-23, 30-day from 2026-10-22
const tx = (d: string, nature: string, inQ: number, out: number): [string, string, string, number, number, number, number?, string?] => [d, "X", nature, inQ, out, 0];
const ledger = (close: number, lines: ReturnType<typeof tx>[]) => ({ from: "2026-05-21", to: "2026-11-21", parts: [{ name: "PART A", no: "123456", close, tx: lines }] });
const row = (l: ReturnType<typeof ledger>, orders: Parameters<typeof buildPoData>[2] = [], po: Parameters<typeof buildPoData>[1]["lines"] = []) =>
  buildPoData(l, { to: "2026-11-21", lines: po, received: [] }, orders, [], []).parts[0];

describe("buildPoData rules", () => {
  it("band, 15-day need, order qty and trend", () => {
    // 90 used in 3 months, 60 of them in the last 30 days, 10 in stock
    const r = row(ledger(10, [tx("2026-09-01", "Material Issue", 0, 30), tx("2026-11-01", "Soft Issue", 0, 60), tx("2026-08-01", "Material Issue", 0, 99)]));
    expect(r.slice(2, 10)).toEqual(["HIGH", 10, 90, 60, 15, 5, 5, "RISING - 15 DAY QTY MAY BE LOW"]);
  });
  it("critical when moving with no stock; negative stock counts as zero for the order", () => {
    const r = row(ledger(-4, [tx("2026-10-01", "Material Issue", 0, 9)]));
    expect([r[2], r[7]]).toEqual(["CRITICAL", 2]);
  });
  it("non-moving and too-few labels", () => {
    expect(row(ledger(5, []))[2]).toBe("NON-MOVING");
    expect(row(ledger(5, [tx("2026-10-01", "Material Issue", 0, 2)]))[9]).toBe("TOO FEW ISSUES TO JUDGE");
  });
  it("order status from the last order and receipts after it; open PO lines reduce the net qty", () => {
    const l = ledger(0, [tx("2026-10-01", "Material Issue", 0, 90), tx("2026-11-10", "Material MRN", 2, 0)]);
    const order = [{ d: "2026-11-05", tokens: ["123456", "PART A"], q: 5 }];
    expect(row(l, order)[13]).toBe("PART RECEIVED");
    expect(row(l, [{ d: "2026-11-15", tokens: ["PART A"], q: 5 }])[13]).toBe("PENDING");
    const r = row(l, order, [{ poNo: "PO/1", d: "2026-11-12", supplier: "S", item: "PART A", balance: 4 }]);
    expect([r[7], r[8], r[16], r[20]]).toEqual([15, 11, 4, "PO/1"]);
  });
});

describe("vendor lead time", () => {
  it("counts days from PO date to last MRN date, overall, per vendor and per part", () => {
    const lead = leadTimes([
      ["ACME", "Brake Pad", "2026-10-01", "2026-10-05"], // 4 days
      ["ACME", "brake  pad", "2026-10-10", "2026-10-20"], // 10 days, same part (spacing/case ignored)
      ["ZED", "Filter", "2026-10-01", "2026-10-02"], // 1 day
    ])!;
    expect(lead.all).toEqual([3, 5, 4, 1, 10]); // count, average, median, fastest, slowest
    expect(lead.vendors[0].slice(0, 7)).toEqual(["ACME", 2, 7, 7, 4, 10, 1]); // slowest average first; 1 part
    expect(lead.parts.find((p) => p[1] === "ACME")!.slice(0, 8)).toEqual(["Brake Pad", "ACME", 2, 7, 7, 4, 10, "20/10/2026"]); // last received
  });
  it("is left out when nothing has been received", () => expect(leadTimes([])).toBeUndefined());
});

describe("KML back order", () => {
  const header = ["Account Name", "Order Number", "Order Date", "Order Item Status", "Part No", "Part Desc", "Pending Qty"];
  it("reads pending lines and skips cancelled or zero ones", () => {
    const rows = [header, ["KML", "BO/2", new Date("2026-11-24"), "New", 123456, "PART A", 3], ["KML", "BO/1", new Date("2026-11-20"), "New", "999", "part a", 2], ["KML", "BO/3", new Date("2026-11-25"), "Cancelled", "123456", "PART A", 9], ["KML", "BO/4", new Date("2026-11-25"), "New", "123456", "PART A", 0]];
    expect(parseBackOrder(rows).map((b) => [b.orderNo, b.qty])).toEqual([["BO/2", 3], ["BO/1", 2]]);
  });
  it("reads the pending-only export, where the quantity column is Requested Qty", () => {
    const h2 = ["Account Name", "Order Number", "Order Date", "Days Pending", "Part No", "Part Desc", "Part Type Indicator", "Requested Qty"];
    const bo = parseBackOrder([h2, ["KML", "CPO/1", new Date("2026-11-24"), 22, "271526710127", "ASSY FIL", "Tata Motors Part", 2]]);
    expect(bo.map((b) => [b.no, b.orderNo, b.qty])).toEqual([["271526710127", "CPO/1", 2]]);
  });
  it('reads the export whose quantity column is "QTY " (trailing space)', () => {
    const h3 = ["Account Name", "Order Number", "Order Date", "Part No", "Part Desc", "QTY ", "Order Item Status"];
    const bo = parseBackOrder([h3, ["KML", "CPO/9", new Date("2026-12-22"), 278620999825, "SUPPORT  FAN", 1, "New"]]);
    expect(bo.map((b) => [b.no, b.qty])).toEqual([["278620999825", 1]]);
  });
  it("joins to the part by number, else by name; oldest order shown; reduces the net order qty", () => {
    const l = ledger(0, [tx("2026-10-01", "Material Issue", 0, 90)]);
    const bo = parseBackOrder([header, ["KML", "BO/2", new Date("2026-11-24"), "New", 123456, "X", 3], ["KML", "BO/1", new Date("2026-11-20"), "New", "999", "part  a", 2]]);
    const r = buildPoData(l, { to: "2026-11-21", lines: [], received: [] }, [], [], [], bo).parts[0];
    // order qty 15, KML pending 5 (3 by number + 2 by name) → net 10; KML since the oldest order, its number kept
    expect([r[7], r[8], r[14], r[15], r[19]]).toEqual([15, 10, 5, "20/11/2026", "BO/1"]);
  });
  it("finds the part when the KML number carries a variant suffix (268081100139J1)", () => {
    const l = { ...ledger(0, []), parts: [{ name: "ASSY FRESH AIR GRILL INNER", no: "268081100139", close: 0, tx: [] }] };
    const bo = parseBackOrder([header, ["KML", "BO/9", new Date("2026-12-01"), "New", "268081100139J1", "FRESH AIR GRILL ASSY INNER BS6-PH2", 1]]);
    expect(buildPoData(l, { to: "2026-11-21", lines: [], received: [] }, [], [], [], bo).parts[0][14]).toBe(1);
  });
  it("finds the part by a number written in the ledger part name, only when one part has it", () => {
    const P = (name: string, no: string) => ({ name, no, close: 0, tx: [] });
    const l = { ...ledger(0, []), parts: [P("CLUTCH PLATE 395 BS6 TATA 4625 ( 272425200247 )", "272425200287"), P("SEAL KIT ( 55555 )", "A1"), P("SEAL KIT BIG ( 55555 )", "A2")] };
    const bo = parseBackOrder([header, ["KML", "BO/7", new Date("2026-12-01"), "New", "272425200247", "CLUTCH DISC", 2], ["KML", "BO/8", new Date("2026-12-01"), "New", "55555", "SEAL", 4]]);
    const parts = buildPoData(l, { to: "2026-11-21", lines: [], received: [] }, [], [], [], bo).parts;
    expect(parts.map((p) => p[14])).toEqual([2, 0, 0]); // 55555 sits in two part names: ambiguous, not matched
  });
});

describe("KMT pending window", () => {
  it("counts only PO Register lines dated from 1 Nov 2026", () => {
    const l = ledger(0, [tx("2026-10-01", "Material Issue", 0, 90)]);
    const r = row(l, [], [
      { poNo: "PO/OLD", d: "2026-10-31", supplier: "S", item: "PART A", balance: 7 },
      { poNo: "PO/NEW", d: "2026-11-01", supplier: "S", item: "PART A", balance: 4 },
    ]);
    expect([r[16], r[17], r[20]]).toEqual([4, "01/11/2026", "PO/NEW"]);
  });
});

describe("vendor", () => {
  it("is the last real supplier; a KMT Non Bill receipt is not a vendor", () => {
    const mrn = (d: string, who: string): ReturnType<typeof tx> => [d, who, "Material MRN", 1, 0, 0];
    const l = ledger(0, [mrn("2026-10-01", "SHEETAL MOTORS"), mrn("2026-11-01", "KMT Non Bill")]);
    expect(row(l)[10]).toBe("SHEETAL MOTORS");
    expect(row(ledger(0, [mrn("2026-11-01", "KMT Non Bill")]))[10]).toBe("");
  });
});

describe("vendors of the last 6 months", () => {
  const mrn = (d: string, who: string, q: number, amt: number, make = ""): ReturnType<typeof tx> => [d, who, "Material MRN", q, 0, 0, amt, make];
  const vin = (lines: ReturnType<typeof tx>[]) => buildPoData(ledger(0, lines), { to: "2026-11-21", lines: [], received: [] }, [], [], []).vin?.["0"];
  it("lists every inward, newest first, with price per unit, when 2+ vendors supplied the part", () => {
    expect(vin([mrn("2026-09-01", "A MOTORS", 2, 500), mrn("2026-10-01", "KMT Non Bill", 1, 0), mrn("2026-11-01", "B MOTORS", 4, 1000, "TATA")])).toEqual([
      ["B MOTORS", "01/11/2026", 4, 250, "TATA"],
      ["A MOTORS", "01/09/2026", 2, 250, ""],
    ]);
  });
  it("leaves out single-vendor parts and receipts older than 6 months", () => {
    expect(vin([mrn("2026-09-01", "A MOTORS", 2, 500), mrn("2026-11-01", "A MOTORS", 1, 250)])).toBeUndefined();
    expect(vin([mrn("2026-04-01", "OLD VENDOR", 1, 100), mrn("2026-11-01", "A MOTORS", 1, 250)])).toBeUndefined();
  });
});

describe("vendor lead time analysis (ADR-053, 054)", () => {
  // [supplier, item, PO date, last MRN date, rate, make, received value]
  const lead = leadTimes(
    [
      ["ACME", "Pad", "2026-10-01", "2026-10-05", 100, "TATA", 200], // Oct: 4
      ["ACME", "Pad", "2026-10-20", "2026-10-26", 120, "TATA", 120], // Oct: 6
      ["ACME", "Pad", "2026-10-30", "2026-11-02", 110, "LUMAX", 110], // Nov: 3 (counts in the month it arrived)
      ["ACME", "Pad", "2026-12-01", "2026-12-03", 0, "", 0], // Dec: still running, left out of the months
      ["ZED", "Filter", "2026-11-01", "2026-11-09", 50, "", 50], // Nov: 8; nothing in Oct
    ],
    "2026-12-11",
    [
      { poNo: "P1", d: "2026-11-20", supplier: "ACME", item: "Pad", balance: 2 }, // open, waiting 21 days
      { poNo: "P0", d: "2026-10-01", supplier: "ACME", item: "Pad", balance: 9 }, // before the pending window: not counted
    ],
  )!;
  const acme = lead.vendors.find((v) => v[0] === "ACME")!, zed = lead.vendors.find((v) => v[0] === "ZED")!;
  it("six full months, by receipt month, for the whole register and per vendor", () => {
    expect(lead.months).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(lead.monthly!.slice(4)).toEqual([[5, 2], [5.5, 2]]);
    expect((acme[9] as unknown[]).slice(4)).toEqual([[5, 2], [3, 1]]);
    expect((zed[9] as unknown[]).slice(4)).toEqual([["", 0], [8, 1]]);
  });
  it("90% within, received value and open orders per vendor", () => {
    expect(acme[7]).toBe(6); // ACME lines took 2, 3, 4, 6 days
    expect(acme[8]).toBe(430);
    expect((acme[10] as unknown[]).slice(0, 2)).toEqual([1, 21]);
    expect(((acme[10] as unknown[])[2] as unknown[][])[0][4]).toBe(21);
    expect(zed[10]).toEqual([0, 0]);
  });
  it("part rows carry the average PO rate and the latest make", () => {
    expect(lead.parts.find((p) => p[1] === "ACME")!.slice(8)).toEqual([110, ""]); // rate of the 3 rated lines; latest receipt has no make
    expect(lead.parts.find((p) => p[1] === "ZED")!.slice(8)).toEqual([50, ""]);
  });
});

describe("fastest vendor for an order-list part (ADR-054)", () => {
  it("names the vendor with the lowest average when 2+ vendors delivered the part", () => {
    const l = ledger(0, [tx("2026-10-01", "Material Issue", 0, 90)]);
    const received: Parameters<typeof leadTimes>[0] = [
      ["SLOW CO", "PART A", "2026-10-01", "2026-10-11"],
      ["QUICK CO", "part  a", "2026-10-01", "2026-10-03"],
    ];
    expect(buildPoData(l, { to: "2026-11-21", lines: [], received }, [], [], []).fast?.["0"]).toEqual(["QUICK CO", 2, 1]);
    expect(buildPoData(l, { to: "2026-11-21", lines: [], received: received.slice(0, 1) }, [], [], []).fast?.["0"]).toBeUndefined();
  });
});

describe("vendor falls back to the PO Register when the ledger has no supplier MRN", () => {
  const l = ledger(0, [tx("2026-10-01", "Issue", 0, 2)]);
  it("takes the latest PO Register receipt for the part", () => {
    const r = buildPoData(l, { to: "2026-11-21", lines: [], received: [["OLD CO", "PART A", "2026-06-01", "2026-06-05"], ["NEWER CO", "part a", "2026-07-01", "2026-07-09"]] }, [], [], []).parts[0];
    expect(r[10]).toBe("NEWER CO");
  });
  it("else whom it was last ordered from", () => {
    const r = buildPoData(l, { to: "2026-11-21", lines: [{ poNo: "1", d: "2026-08-01", supplier: "ORDER CO", item: "PART A", balance: 2 }], received: [] }, [], [], []).parts[0];
    expect(r[10]).toBe("ORDER CO");
  });
});
