# Security Requirements

## Authentication
Every page, the dashboards in `public/legacy` and every API route require sign-in (`src/proxy.ts` plus a check in each data API; ADR-023). Wrong tries are limited per address and per username; unknown usernames take as long as wrong passwords.

## Authorization
- Supervisors see only their own figures. Enforced in Postgres row-level security **and** checked in API routes.
- Only admins can upload data (`/update`; checked on the server, same-site requests only). Accounts are added on the PC with `npm run user:add` (ADR-024).
- Supervisor-only figures: not built yet (TASK-502/503).

## Secrets
- Supabase service key, upload secret key: only in `.env.local` (local) and Vercel environment variables.
- Never in client-side code, never in Git. `.env.example` lists names only.

## Database
- Row-level security on every table.
- Browser uses the anon key only; the service key is used server-side only.
- Daily backups once in production.

## Input
- Validate every request body and query parameter.

## File Uploads
Validate before touching stored data:
- File type: `.xlsx` only (check content, not just the name)
- File size: max 100 MB (Part Life reports are ~70 MB)
- Filename: only the cleaned bare name is kept; replace is allowed only for a file listed in that folder; nothing is overwritten except the replaced file, which moves to `_old/` first
- Layout: checked by the import when **Update dashboard** runs; a wrong file fails the update and the dashboard keeps its previous data, but the wrong file stays in the folder (old one in `_old/`). To do: an "Undo upload" button.

## Data privacy
- Company Excel files (driver names, vehicles, costs) never go into Git or GitHub.
- The sync program authenticates with its own revocable key per PC.

## Office-network hosting (ADR-040), checked 2026-12-01
- Sign-in over plain HTTP on the office network (`ALLOW_HTTP_LOGIN=1`): the session cookie is still HttpOnly and SameSite=Lax but not Secure, so it crosses the office network unencrypted. Acceptable inside the office only; never on an internet-facing host.
- Wrong-password lock: 5 tries, then 10 minutes, counted per username **and** per computer. A locked computer blocks every user on that computer (by design: one PC cannot try many names); other computers are not affected.
- Known limit: the computer count reads the `x-forwarded-for` header, which a client can set itself, so the per-computer count can be dodged; the per-username count cannot. Moves to the database with TASK-501.
- Automated probes: `tests/browser/security.cjs` (headers, cookie flags, signed-out APIs and pages, forged/made-up sessions, upload abuse: viewer, cross-site, .exe, renamed non-Excel, folder-escaping names, replace outside the folder, over 100 MB, and the real lockout). 27/27 on 2026-12-01.
