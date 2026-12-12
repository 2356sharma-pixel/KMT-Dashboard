// Imports the PO DATA folder (Stock Ledger, PO Register, R PARTS order lists) for the PO Dashboard.
// Part Awaiting comes from the Vehicle Hold For Parts folder: one file feeds both dashboards.
// Usage: npm run import:po [-- <folder>]   (default: ./PO DATA)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildPoData, KMT_PENDING_FROM, parseAwaiting, parseBackOrder, parseLedger, parseOrders, parsePoRegister } from "@/features/po/parse";
import { savePoData } from "@/services/poStore";
import { readRows, readSheets, text } from "@/utils/excel";

const dir = path.resolve(process.argv[2] ?? path.join(process.env.DATA_FOLDERS_ROOT ?? process.cwd(), "PO DATA"));

const holdDir = path.join(process.env.DATA_FOLDERS_ROOT ?? process.cwd(), "Vehicle Hold For Parts");

function pick(label: string, re: RegExp, from = dir) {
  const hits = readdirSync(from).filter((f) => re.test(f) && !f.startsWith("~$"));
  if (hits.length !== 1) throw new Error(`Expected exactly one ${label} in ${from}, found ${hits.length ? hits.join(", ") : "none"}.`);
  return hits[0];
}

async function main() {
  const t0 = Date.now();
  const files = {
    ledger: pick("Stock Ledger (stock ledger*.xlsx)", /^stock ledger.*\.xlsx$/i),
    register: pick("PO Register (po_register*.xlsx)", /^po[_ ]register.*\.xlsx$/i),
    orders: pick("R PARTS order lists (r parts*.xlsx)", /^r parts.*\.xlsx$/i),
    // same rule as the Vehicle Hold import: the one workbook in that folder, whatever its name
    awaiting: pick("Part Awaiting workbook (.xlsx)", /\.xlsx$/i, holdDir),
  };
  // KML back order (optional): the "...BACK ORDER <date>.xlsx" export of pending KML orders (ADR-048)
  const read = (f: string) => readFileSync(path.join(dir, f));
  // found by its columns, not its name (it has come as "KMT BACK ORDER <date>" and "KM BO <date>"): any other workbook
  // in the folder whose header has "Part No" and "Pending Qty"
  const known = new Set(Object.values(files));
  const boFiles: string[] = [];
  const boRows = new Map<string, Awaited<ReturnType<typeof readRows>>>();
  for (const f of readdirSync(dir).filter((x) => /\.xlsx$/i.test(x) && !x.startsWith("~$") && !known.has(x))) {
    const rows = await readRows(read(f));
    if (rows.some((r) => r.some((c) => text(c) === "Part No") && r.some((c) => text(c) === "Pending Qty"))) {
      boFiles.push(f);
      boRows.set(f, rows);
    }
  }
  if (boFiles.length > 1) throw new Error(`Expected at most one KML back order workbook in ${dir}, found ${boFiles.join(", ")}. Keep only the latest.`);
  const ledger = parseLedger(await readRows(read(files.ledger)));
  const register = parsePoRegister(await readRows(read(files.register)));
  const orders = parseOrders(await readSheets(read(files.orders)));
  const awaiting = parseAwaiting(await readSheets(readFileSync(path.join(holdDir, files.awaiting))));
  const backOrders = boFiles.length ? parseBackOrder(boRows.get(boFiles[0])!) : [];
  const data = buildPoData(ledger, register, orders, awaiting, [...Object.values(files), ...boFiles], backOrders);
  await savePoData(data);

  const by = (c: number) => data.parts.reduce<Record<string, number>>((o, p) => ((o[String(p[c])] = (o[String(p[c])] ?? 0) + 1), o), {});
  console.log(`Ledger ${data.meta.ps} to ${data.meta.pe}: ${data.parts.length} parts, ${ledger.parts.reduce((s, p) => s + p.tx.length, 0)} lines.`);
  console.log(`Bands: ${JSON.stringify(by(2))}`);
  console.log(`Order status: ${JSON.stringify(by(13))}`);
  console.log(`KML back order: ${backOrders.length} pending lines${boFiles.length ? ` (${boFiles[0]})` : " (no Back Order workbook)"}, on ${data.parts.filter((p) => Number(p[14]) > 0).length} parts.`);
  console.log(`Orders read: ${orders.length}; open PO lines counted as KMT pending: ${register.lines.filter((l) => l.d >= KMT_PENDING_FROM).length} from ${KMT_PENDING_FROM} (${register.lines.length} open in the register, to ${data.meta.rp}); received lines for lead time: ${register.received.length}; awaiting rows: ${awaiting.length}, open: ${data.held.length}.`);
  console.log(`Parts to order: ${data.parts.filter((p) => Number(p[7]) > 0).length}. Done in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
}

main().catch((e: Error) => {
  console.error(`Import failed: ${e.message}`);
  process.exit(1);
});
