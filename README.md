# KM Trans Fleet Dashboard

Web dashboard for K M Trans Logistics: workshop supervisor performance and spare-part life, viewable on PC and mobile.

**Status:** Supervisor Performance dashboard working on localhost (Jan–Oct 2026). Part Life, data sync, login and deploy still to do. See `TASKS.md` and `docs/MEMORY.md`.

## Docs
| File | Purpose |
|---|---|
| `docs/PRD.md` | What we build and why |
| `docs/ARCHITECTURE.md` | How it is built |
| `docs/DESIGN.md` | How it looks |
| `docs/RULES.md` | How code is written |
| `TASKS.md` | What to build next |
| `docs/DECISIONS.md` | Why we chose what we chose |
| `docs/MEMORY.md` | Current state |
| `docs/TEST_PLAN.md` | How we check it works |
| `docs/SECURITY.md` | How we protect it |
| `PRODUCT.md` | Product and data facts (used by Impeccable) |

## Data
Source Excel files live **outside** this folder in `../supervisor` and `../Part Life`, and are never committed.

## Run locally
Needs Node.js 24.
```
npm install
npm run dev                  # http://localhost:3000
```
Load the data first (`npm run import:part-life` and `npm run import:ancillary` for the other two dashboards).

Load the supervisor data first (reads `../supervisor`; repeat after updating the Excel files):
```
npm run import:supervisor
```
It needs exactly one each of `master sheet*.xlsx`, `combined report*.xlsx`, `jobsheet register*.xlsx` and `vehicle listing*.xlsx` in that folder.

`.env.local` (copied from `.env.example`) is only needed once Supabase is set up.

## Checks
| Command | What it does |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no output files |
| `npm test` | Unit tests (Vitest, `tests/unit`) |
| `npm run test:e2e` | Browser tests at 375 / 768 / 1440px (Playwright, `tests/e2e`; first run: `npx playwright install chromium`) |
| `npm run check` | Lint + typecheck + unit tests + production build |

## Troubleshooting
- **"Jest worker encountered 2 child process exceptions"** on a page: the dev server was left running from an earlier session and its compile helpers crashed. Stop it (close its terminal, or end the `node` process on port 3000) and run `npm run dev` again.
- **Pages keep reloading by themselves** (stuck on "Loading…"): the `.next` build cache is stale. Stop the dev server, delete the `.next` folder (it is rebuilt automatically; no code or data is lost) and run `npm run dev` again.
