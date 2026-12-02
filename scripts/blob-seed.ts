// One-time: copies the Excel files from the dashboard folders on this PC to the site's Blob store (ADR-045), with the same
// "<folder>/<file>" names the hosted Update data page uses. Skips files already there. Needs BLOB_READ_WRITE_TOKEN
// (`vercel env pull .env.blob` then: node --env-file=.env.blob --import tsx scripts/blob-seed.ts).
import { createReadStream, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { head, put } from "@vercel/blob";
import { SOURCES } from "@/features/update/sources";

const ROOT = process.env.DATA_FOLDERS_ROOT ?? path.join(process.cwd(), "..");
for (const s of SOURCES) {
  const dir = path.join(ROOT, s.folder);
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    const full = path.join(e.parentPath, e.name);
    const rel = path.relative(dir, full).split(path.sep).join("/");
    if (!e.isFile() || !/\.xlsx$/i.test(e.name) || e.name.startsWith("~$") || rel.split("/").includes("_old") || rel.split("/").length > 2) continue;
    const pathname = `${s.folder}/${rel}`;
    if (await head(pathname).catch(() => null)) {
      console.log(`already there: ${pathname}`);
      continue;
    }
    const mb = (statSync(full).size / 1048576).toFixed(1);
    await put(pathname, createReadStream(full), { access: "private", addRandomSuffix: false, multipart: true, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    console.log(`uploaded ${pathname} (${mb} MB)`);
  }
}
