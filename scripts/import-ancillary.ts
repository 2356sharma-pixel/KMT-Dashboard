// Imports ANCILLARY VENDOR EVALUATION MASTER (ancillary items + injectors) for the Ancillary Vendor Scorecard page.
// Usage: npm run import:ancillary [-- <folder>]   (default: ../ANCILLARY)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildScorecard } from "@/features/ancillary/parse";
import { parseVehicleListing } from "@/features/supervisor/parse";
import { saveAncillaryData } from "@/services/ancillaryStore";
import { readRows, readSheets, text } from "@/utils/excel";

const dir = path.resolve(process.argv[2] ?? path.join(process.env.DATA_FOLDERS_ROOT ?? path.join(process.cwd(), ".."), "ANCILLARY"));

function pick(label: string, re: RegExp, required = true) {
  const hits = readdirSync(dir).filter((f) => re.test(f) && !f.startsWith("~$"));
  if (hits.length > 1 || (required && !hits.length)) {
    throw new Error(`Expected exactly one ${label} in ${dir}, found ${hits.length ? hits.join(", ") : "none"}.`);
  }
  return hits[0];
}

async function main() {
  const master = pick("vendor evaluation master (*ancillary*.xlsx)", /ancillary.*\.xlsx$/i);
  const listingFile = pick("Vehicle Listing (vehicle listing*.xlsx)", /^vehicle listing.*\.xlsx$/i, false);
  let listing = new Map<string, { model: string; year: string }>();
  let listDate = "";
  if (listingFile) {
    const rows = await readRows(readFileSync(path.join(dir, listingFile)));
    listing = parseVehicleListing(rows);
    listDate = rows.slice(0, 12).flat().map((c) => text(c)).find((t) => /^\d{2}\/\d{2}\/\d{2,4}$/.test(t)) ?? "";
  }
  const data = buildScorecard(await readSheets(readFileSync(path.join(dir, master))), listing, listDate, [master, listingFile].filter(Boolean) as string[]);
  await saveAncillaryData(data);

  const by = (s: "ANC" | "INJ") => data.recs.filter((r) => r.src === s).length;
  const months = [...new Set(data.recs.map((r) => r.mon).filter(Boolean))].sort();
  console.log(`Imported ${data.recs.length} jobs: ${by("ANC")} ancillary, ${by("INJ")} injector; months ${months[0]} to ${months.at(-1)}.`);
  console.log(`Vendors: ${JSON.stringify(Object.fromEntries([...new Set(data.recs.map((r) => r.vendor))].map((v) => [v, data.recs.filter((r) => r.vendor === v).length])))}`);
  console.log(`Data-quality notes: ${data.dq.length}. Fleet models: ${Object.keys(data.fleet).length}, Vehicle Listing dated ${listDate || "?"}.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
