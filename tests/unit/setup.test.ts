import { expect, test } from "vitest";
import tsconfig from "../../tsconfig.json";

// Guards the "@/..." import alias that vitest.config.ts mirrors from tsconfig.
test("tsconfig keeps the @/* alias pointing at src", () => {
  expect(tsconfig.compilerOptions.paths["@/*"]).toEqual(["./src/*"]);
});
