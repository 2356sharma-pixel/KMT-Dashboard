// Builds the isolated test copy the browser tests run against, so they never touch the real data, folders or accounts.
// Usage: node tests/browser/setup.mjs [test dir]   (default: <temp>/kmt-e2e). Then start the server it prints.
import { randomBytes, scryptSync } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const T = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "kmt-e2e"));
const project = process.cwd();
if (!existsSync(path.join(project, "package.json"))) throw new Error("Run this from the fleet-dashboard folder.");
if (T.startsWith(path.resolve(project, ".."))) throw new Error("Put the test copy outside the Dashboard folder.");

rmSync(T, { recursive: true, force: true });
// dashboard data: everything except real accounts and the real update history
cpSync(path.join(project, "data"), path.join(T, "data"), { recursive: true, filter: (f) => !/users\.json$|update-history\.json$/.test(f) });
// the two source folders the update test replaces and re-imports (workbooks only, no backups)
for (const folder of ["Vehicle Hold For Parts", "PO DATA"]) {
  const from = path.join(project, "..", folder);
  mkdirSync(path.join(T, "folders", folder), { recursive: true });
  for (const f of readdirSync(from)) if (/\.xlsx$/i.test(f) && !f.startsWith("~$")) cpSync(path.join(from, f), path.join(T, "folders", folder, f));
}
// test-only accounts (these passwords exist only in the test copy)
const user = (username, password, role) => {
  const salt = randomBytes(16).toString("base64url");
  return { username, salt, hash: scryptSync(password, salt, 64).toString("base64url"), role };
};
writeFileSync(path.join(T, "data", "users.json"), JSON.stringify([user("e2e-admin", "e2e-test-password-admin", "admin"), user("e2e-viewer", "e2e-test-password-viewer", "viewer")]));

const env = `DATA_DIR="${path.join(T, "data")}" DATA_FOLDERS_ROOT="${path.join(T, "folders")}" AUTH_SECRET=${randomBytes(48).toString("base64url")}`;
console.log(`Test copy ready in ${T}\n\nStart the test server (Git Bash), after "npm run build":\n  ${env} npx next start -p 3100\n\nThen:\n  node tests/browser/fullpass.cjs "${T}"\n  node tests/browser/login.cjs "${path.join(T, "shots")}"\n  node tests/browser/load.mjs`);
