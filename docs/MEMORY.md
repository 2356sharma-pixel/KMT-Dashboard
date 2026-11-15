# Project Memory

## Current Status
Next.js 16 app scaffolded (TASK-101) with lint, typecheck, Vitest and Playwright set up and passing (TASK-102). No dashboard pages yet.

## Completed
- Product context captured (`PRODUCT.md`)
- Project docs created per Vibe Coding Guide
- Git initialised (local only, no GitHub remote yet)
- TASK-101 Next.js 16.4 + React 19 + TypeScript + Tailwind 4 app
- TASK-102 Checks: `npm run lint`, `typecheck`, `test` (Vitest 5), `test:e2e` (Playwright, 375/768/1440), `check`; `@types/node` raised to ^24 to match Node 24
- Tools installed: Node.js v24, Git, Claude Code plugins (ponytail, impeccable) and design skills

## Data on hand (outside the repo, in `../`)
- `supervisor/master sheet.xlsx`: monthly supervisor blocks Jan–Oct 2026
- `supervisor/COMBINED REPORT 1 JAN TO 31 OCT.xlsx`: Jan–Oct totals
- `supervisor/Jobsheet Register [4186].xlsx`, `supervisor/Vehicle Listing.xlsx`
- `supervisor/SUPERVISOR PERFORMANCE DASHBOARD.html`: existing dashboard (data embedded up to Sep)
- `Part Life/*.xlsx`: spare replacement detail per part type, 2021–2026

## Current Task
TASK-201 Parser for `master sheet.xlsx`.

## Waiting on the user
- Login user list, later (TASK-502)
- Hosting domain record for `dashboard.kmtrans.in`, at deploy

## Decided 2026-11-15
- Data update: sync program on the PC + admin upload page (ADR-005)
- Vehicle model/year section kept (ADR-008)

## On hold
- TASK-103 GitHub and TASK-104 Supabase, paused by the user (2026-11-15). Code stays in local Git; data uses a local store (ADR-009).

## Known Issues
- Ponytail's prompt hook is blocked by the Team account's security default; switch ponytail levels by asking Claude.

## Next Step
TASK-201: parse the master sheet's month blocks, with unit tests against the real Jan–Oct file.
