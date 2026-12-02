// Used by .github/workflows/update-data.yml: downloads the Excel files the site listed (FILES = JSON [{path, url}])
// into ROOT/<path>, i.e. the same folder layout as on a PC. Paths are checked so nothing lands outside ROOT.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(process.env.ROOT);
const files = JSON.parse(process.env.FILES ?? "[]");
if (!files.length) throw new Error("No files to download.");
for (const f of files) {
  const dest = path.resolve(root, f.path);
  if (!dest.startsWith(root + path.sep) || !/\.xlsx$/i.test(dest)) throw new Error(`Refused path ${f.path}`);
  const r = await fetch(f.url);
  if (!r.ok) throw new Error(`Download failed (${r.status}) for ${f.path}`);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, Buffer.from(await r.arrayBuffer()));
  console.log(`got ${f.path}`);
}
