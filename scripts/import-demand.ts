// Imports the Demand Analysis folder (Outward Register [4199] + Vehicle Listing [4206]) for the Parts demand dashboard.
// Usage: npm run import:demand [-- <folder>]   (default: ./Demand Analysis)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildDemandData } from "@/features/demand/parse";
import { saveDemandData } from "@/services/demandStore";
import { readRows } from "@/utils/excel";

const dir = path.resolve(process.argv[2] ?? path.join(process.env.DATA_FOLDERS_ROOT ?? process.cwd(), "Demand Analysis"));

function pick(label: string, re: RegExp) {
  const hits = readdirSync(dir).filter((f) => re.test(f) && !f.startsWith("~$"));
  if (hits.length !== 1) throw new Error(`Expected exactly one ${label} in ${dir}, found ${hits.length ? hits.join(", ") : "none"}.`);
  return hits[0];
}

async function main() {
  const t0 = Date.now();
  const out = pick("Outward Register (outward register*.xlsx)", /^outward register.*\.xlsx$/i);
  const veh = pick("Vehicle Listing (vehicle listing*.xlsx)", /^vehicle listing.*\.xlsx$/i);
  const data = buildDemandData(await readRows(readFileSync(path.join(dir, out))), await readRows(readFileSync(path.join(dir, veh))), [out, veh]);
  await saveDemandData(data);
  const v = data.parts.reduce((s, p) => s + data.months.reduce((a, _, m) => a + Number(p["v" + String(m + 1).padStart(2, "0")]), 0), 0);
  console.log(`Outward ${data.from} to ${data.to} (${data.months.length} months): ${data.parts.length} parts, ${data.vparts.length} vehicles, ${data.models.length} model-years, issue value Rs ${Math.round(v).toLocaleString("en-IN")}.`);
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
