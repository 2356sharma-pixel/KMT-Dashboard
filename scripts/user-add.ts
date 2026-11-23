// Adds a sign-in account, or sets a new password for an existing one (ADR-023).
// Usage: npm run user:add -- <username>     (asks for the password; or set NEW_PASSWORD for scripts)
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { hashPassword } from "@/lib/auth";
import { loadUsers, saveUsers } from "@/services/userStore";

const ENV = path.join(process.cwd(), ".env.local");

/** The session signing key lives only in .env.local (never in Git); created once. */
function ensureSecret() {
  const text = existsSync(ENV) ? readFileSync(ENV, "utf8") : "";
  if (/^AUTH_SECRET=.{32,}$/m.test(text)) return false;
  appendFileSync(ENV, `${text && !text.endsWith("\n") ? "\n" : ""}AUTH_SECRET=${randomBytes(48).toString("base64url")}\n`);
  return true;
}

function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  out._writeToOutput = (s) => out.output.write(s.includes(question) ? s : ""); // hide what is typed
  return new Promise((done) => rl.question(question, (a) => (rl.close(), process.stdout.write("\n"), done(a))));
}

async function main() {
  const username = (process.argv[2] ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new Error("Give a username of 3–40 letters, numbers, dots, dashes or underscores: npm run user:add -- <username>");

  let password = process.env.NEW_PASSWORD ?? "";
  if (!password) {
    password = await ask(`Password for ${username}: `);
    if ((await ask("Type it again: ")) !== password) throw new Error("The two passwords do not match.");
  }
  if (password.length < 8) throw new Error("Use a password of at least 8 characters.");

  if (ensureSecret()) console.log("Created AUTH_SECRET in .env.local (restart the dev server to use it).");
  const users = (await loadUsers()).filter((u) => u.username !== username);
  const existed = users.length < (await loadUsers()).length;
  users.push({ username, ...hashPassword(password) });
  await saveUsers(users);
  console.log(`${existed ? "Password changed for" : "Added"} ${username}. Accounts: ${users.map((u) => u.username).join(", ")}.`);
}

main().catch((e: Error) => {
  console.error(`Could not add the user: ${e.message}`);
  process.exit(1);
});
