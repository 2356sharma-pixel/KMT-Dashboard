# Security Requirements

## Authentication
Every dashboard page and API route requires login once Phase 5 is done. Until then, the app is not shared beyond the vehicle performance team.

## Authorization
- Supervisors see only their own figures. Enforced in Postgres row-level security **and** checked in API routes.
- Only admins can upload data or manage users.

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
- File size: max 10 MB
- Filename: never used as a path
- Layout: expected headers and month blocks present; otherwise reject the whole file

## Data privacy
- Company Excel files (driver names, vehicles, costs) never go into Git or GitHub.
- The sync program authenticates with its own revocable key per PC.
