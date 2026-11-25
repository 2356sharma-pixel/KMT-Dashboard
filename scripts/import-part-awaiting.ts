// Imports the Vehicle Hold For Parts register for the Part Awaiting page.
// Usage: npm run import:part-awaiting [-- <folder>]   (default: ../Vehicle Hold For Parts)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseHoldWorkbook } from "@/features/part-awaiting/parse";
import { saveHoldData } from "@/services/partAwaitingStore";
import { readNamedSheets } from "@/utils/excel";

const dir = path.resolve(process.argv[2] ?? path.join(process.env.DATA_FOLDERS_ROOT ?? path.join(process.cwd(), ".."), "Vehicle Hold For Parts"));

async function main() {
  const hits = readdirSync(dir).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith("~$"));
  if (hits.length !== 1) throw new Error(`Expected exactly one .xlsx in ${dir}, found ${hits.length ? hits.join(", ") : "none"}.`);
  const { rows, sheets, filled } = parseHoldWorkbook(await readNamedSheets(readFileSync(path.join(dir, hits[0]))));
  console.log(`Sheets read: ${sheets.join(" + ")}. Model / year / OEM filled from the lookup sheets on ${filled} lines.`);
  await saveHoldData({ rows, source: hits[0], updatedAt: new Date().toISOString() });

  const bad = rows.filter((r) => !r.d).length;
  const open = rows.filter((r) => !r.f).length;
  const ds = rows.map((r) => r.d).filter(Boolean).sort();
  console.log(`Imported ${rows.length} part lines, ${new Set(rows.map((r) => r.v)).size} vehicles, dates ${ds[0]} to ${ds.at(-1)}.`);
  console.log(`Without a readable hold date: ${bad}. Not yet fulfilled: ${open}.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
