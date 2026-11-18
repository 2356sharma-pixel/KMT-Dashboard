// Imports ANCILLARY VENDOR EVALUATION MASTER (ancillary items + injectors) from a folder.
// Usage: npm run import:ancillary [-- <folder>]   (default: ../ANCILLARY)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseAncillary } from "@/features/ancillary/parse";
import { parseVehicleListing } from "@/features/supervisor/parse";
import { saveAncillaryData } from "@/services/ancillaryStore";
import { readRows, readSheets } from "@/utils/excel";

const dir = path.resolve(process.argv[2] ?? path.join(process.cwd(), "..", "ANCILLARY"));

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
  const listing = listingFile ? parseVehicleListing(await readRows(readFileSync(path.join(dir, listingFile)))) : new Map();
  const data = parseAncillary(await readSheets(readFileSync(path.join(dir, master))), listing, [master, listingFile].filter(Boolean) as string[]);
  await saveAncillaryData(data);

  const by = (k: "ITEM" | "INJECTOR") => data.jobs.filter((j) => j.kind === k);
  const vendors = [...new Set(data.jobs.map((j) => j.vendor))];
  console.log(`Imported ${data.jobs.length} jobs: ${by("ITEM").length} ancillary items, ${by("INJECTOR").length} injectors.`);
  console.log(`Vendors (${vendors.length}): ${vendors.join(" | ")}`);
  console.log(`Repeats: ${data.jobs.filter((j) => j.repeat).length}. Placeholder amounts (≤ ₹10): ${data.check.placeholderAmounts}. Unreadable in dates: ${data.check.unreadableInDate}, completion dates: ${data.check.unreadableDoneDate}.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
