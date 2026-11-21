import { describe, expect, it } from "vitest";
import { codeNumbers, stripGroup } from "@/features/part-life/stock";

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

describe("codeNumbers", () => {
  it.each([
    ["580525200108", ["580525200108"]],
    ["02,6010,35,60", ["02.6010.35.60"]],
    ["KIT 000063 ABS VALVE KIT", ["000063"]],
    ["218248 Bearing Lohr", ["218248"]],
    ["MARUTI FUSE 10 AMP", []],
    ["KIT 8590", []],
    ["IRON PIPE 2 X 2", []],
  ])("%s -> %j", (code, want) => expect(codeNumbers(code)).toEqual(want));
});
