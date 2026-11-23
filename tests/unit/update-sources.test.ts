import { describe, expect, it } from "vitest";
import { safeXlsxName } from "@/features/update/sources";

describe("safeXlsxName", () => {
  it.each([
    ["Stock Ledger [4182].xlsx", "Stock Ledger [4182].xlsx"],
    [String.raw`C:\fakepath\PO_Register [4618].xlsx`, "PO_Register [4618].xlsx"],
    ["../../secret/Vehicle Listing.xlsx", "Vehicle Listing.xlsx"],
    ["report.xls", null],
    ["evil.xlsx.exe", null],
    ["~$open.xlsx", null],
    [".hidden.xlsx", null],
    ["a<b>|c.xlsx", "a_b__c.xlsx"],
  ])("%s -> %s", (input, want) => expect(safeXlsxName(input)).toBe(want));
});
