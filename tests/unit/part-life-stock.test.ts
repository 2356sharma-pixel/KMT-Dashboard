import { describe, expect, it } from "vitest";
import { mergeStock, stripGroup } from "@/features/part-life/stock";

describe("stripGroup", () => {
  it.each([
    ["GeneralGeneral 00073", "General", "00073"],
    ["Body Body 00085", "Body", "00085"],
    ["Body] [Body 00047", "Body", "00047"],
    ["AccessoriesAccessories 00090", "Accessories", "00090"],
    ["Adblue (DEF)Adblue (DEF) 00012", "Adblue (DEF)", "00012"],
    ["580525200108", "Axle", "580525200108"],
    ["TIE ROD END MAHINDRA LH 05035", "Steering", "TIE ROD END MAHINDRA LH 05035"],
    ["GeneralGeneral 00073", "", "00073"],
    ["RadiatorRadiator 00417", "Brake", "00417"],
    ["MARUTI FUSE 20 AMP [MARUTI FUSE 20 AMP]", "Electrical", "MARUTI FUSE 20 AMP [MARUTI FUSE 20 AMP]"],
    ["KIT 892", "Brake", "KIT 892"],
    ["33 7", "Brake", "33 7"],
  ])("%s (group %s) -> %s", (code, group, want) => expect(stripGroup(code, group)).toBe(want));
});


describe("mergeStock (Stock Summary split into period files)", () => {
  it("lists an item once and keeps the part numbers from every file", () => {
    const old = [{ name: "Brake Pad A1", group: "Brake", numbers: ["111"] }, { name: "Filter", group: "Engine", numbers: ["222"] }];
    const nov = [{ name: "BRAKE  PAD a1", group: "Brake", numbers: ["111", "333"] }, { name: "Clutch Plate", group: "Clutch", numbers: [] }];
    const m = mergeStock([old, nov]);
    expect(m.map((x) => x.name)).toEqual(["Brake Pad A1", "Filter", "Clutch Plate"]);
    expect(m[0].numbers).toEqual(["111", "333"]);
    expect(old[0].numbers).toEqual(["111"]); // inputs untouched
  });
});
