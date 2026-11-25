import { expect, test } from "vitest";
import { holdConsumption } from "@/features/part-awaiting/consumption";
import type { HoldRow } from "@/features/part-awaiting/parse";

const row = (p: string, n: string): HoldRow => ({ d: "2026-11-01", v: "1RJ", m: "", y: "", o: "", p, n, f: "", t: null });
test("hold lines get their part's 90-day consumption by part no., then by name", () => {
  const parts = [
    ["BRAKE LINER", "123-45", "LOW", 5, 8],
    ["Jumper Cable", "", "LOW", 1, 2],
  ];
  expect(holdConsumption([row("brake liner front", "12345"), row("jumper  cable", ""), row("unknown", "999")], parts)).toEqual([8, 2, null]);
});
