// Imports the supervisor Excel files from a folder into the local data store.
// Usage: npm run import:supervisor [-- <folder>]   (default: ../supervisor)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseSupervisorFiles } from "@/features/supervisor/parse";
import { saveSupervisorData } from "@/services/supervisorStore";

const dir = path.resolve(process.argv[2] ?? path.join(process.env.DATA_FOLDERS_ROOT ?? path.join(process.cwd(), ".."), "supervisor"));
const files = readdirSync(dir);

function pick(label: string, re: RegExp) {
  const hits = files.filter((f) => re.test(f) && !f.startsWith("~$"));
  if (hits.length !== 1) {
    throw new Error(`Expected exactly one ${label} in ${dir}, found ${hits.length ? hits.join(", ") : "none"}.`);
  }
  return hits[0];
}

async function main() {
  const names = {
    master: pick("master sheet (master sheet*.xlsx)", /^master sheet.*\.xlsx$/i),
    combined: pick("combined report (combined report*.xlsx)", /^combined report.*\.xlsx$/i),
    register: pick("Jobsheet Register (jobsheet register*.xlsx)", /^jobsheet register.*\.xlsx$/i),
    vehicleListing: pick("Vehicle Listing (vehicle listing*.xlsx)", /^vehicle listing.*\.xlsx$/i),
  };
  const read = (f: string) => readFileSync(path.join(dir, f));
  const data = await parseSupervisorFiles({
    master: read(names.master),
    combined: read(names.combined),
    register: read(names.register),
    vehicleListing: read(names.vehicleListing),
  });
  const stored = await saveSupervisorData(data, Object.values(names));
  console.log(`Imported ${data.months[0]}–${data.months.at(-1)} ${data.year}: ${Object.keys(data.combined).length} supervisors, ${data.veh.length} vehicle rows.`);
  console.log(`Register check: ${data.check.matched} of ${data.check.compared} supervisor-months match the reports.`);
  console.log(`Saved at ${stored.updatedAt}.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
