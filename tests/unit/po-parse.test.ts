import { describe, expect, it } from "vitest";
import { buildPoData, leadTimes } from "@/features/po/parse";

// ledger window ends 2026-11-21: 3-month usage from 2026-08-23, 30-day from 2026-10-22
const tx = (d: string, nature: string, inQ: number, out: number): [string, string, string, number, number, number] => [d, "X", nature, inQ, out, 0];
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
    expect(lead.vendors[0]).toEqual(["ACME", 2, 7, 7, 4, 10, 1]); // slowest average first; 1 part
    expect(lead.parts.find((p) => p[1] === "ACME")).toEqual(["Brake Pad", "ACME", 2, 7, 7, 4, 10, "20/10/2026"]); // last received
  });
  it("is left out when nothing has been received", () => expect(leadTimes([])).toBeUndefined());
});
