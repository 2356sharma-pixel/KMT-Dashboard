import { expect, test } from "vitest";
import { safeForHtml } from "@/lib/safeText";

test("Excel text can never become HTML or break out of an attribute", () => {
  const evil = { parts: [["<img src=x onerror=alert(1)>", 'BOLT 1/2" x"onmouseover="x', 5]], "SHREE'S <b>": { n: 1 } };
  const out = safeForHtml(evil);
  const all = JSON.stringify(out);
  expect(all).not.toMatch(/[<>']/);
  expect(all.replace(/\\"/g, "")).not.toMatch(/″"|"″/); // no raw quote left inside strings
  expect(out.parts[0][2]).toBe(5); // numbers untouched
  expect(out.parts[0][1]).toBe("BOLT 1/2″ x″onmouseover=″x");
});
