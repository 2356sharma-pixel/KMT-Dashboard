# Project Memory

## Current Status
Supervisor Performance dashboard works on localhost with Jan–Oct 2026 data (Phase 2 done). Data is loaded with `npm run import:supervisor` until the sync program and upload page exist (Phase 4).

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
TASK-301 Part Life: agree with the user what "part life" means before parsing.

## Waiting on the user
- TASK-209 colour OK, next-phase choice, Manish Jha question (see Next Step)
- Login user list, later (TASK-502)
- Hosting domain record for `dashboard.kmtrans.in`, at deploy

## Decided 2026-11-15
- Data update: sync program on the PC + admin upload page (ADR-005)
- Vehicle model/year section kept (ADR-008)

## On hold
- TASK-103 GitHub and TASK-104 Supabase, paused by the user (2026-11-15). Code stays in local Git; data uses a local store (ADR-009).

## Phase 2 facts worth keeping
- Vehicle section rule (verified 1,765/1,765 rows vs original): jobsheets by In Date month, TAT = Completion Date − In Date, late = > 3 days, all JS types.
- The "Sandeep Kumar (GDNI)" → Manish Jha alias came from the original dashboard; it no longer fits the Jan–Oct data (see Next Step 3).
- ExcelJS normal loader takes minutes on these exports (~30k merged cells); `readRows` streams instead (~2 s).
- Jan–Oct combined report: ORM pending and breakdowns do not equal the sum of the monthly reports (snapshot values); jobs, red, >3 days do. The page's data check lists the differences.
- Original dashboard HTML converted to `public/legacy/supervisor.html` without its embedded data; it fetches `/api/supervisor`.

## Known Issues
- Light-mode text contrast below WCAG AA in the original design (TASK-209), awaiting user OK to darken colours.
- Sandeep Kumar (GDNI) is wrongly renamed to Manish Jha and hidden; awaiting user answer (Next Step 3).
- The shell follows the system light/dark setting; the dashboard keeps its own theme switch.
- Ponytail's prompt hook is blocked by the Team account's security default; switch ponytail levels by asking Claude.

## Next Step (session ended 2026-11-15)
Ask the user, then continue:
1. TASK-209 contrast fix: yes/no?
2. Next phase: Part Life (Phase 3) or sync program + upload page (Phase 4)?
3. Show **Sandeep Kumar (GDNI)** as a normal supervisor, or keep him hidden? Facts: current files never say "Manish Jha"; Sandeep Kumar (GDNI) is in master Jan 47, Feb 77, Oct 25, combined Jan–Oct 150, register 149. The old Jan–Sep combined called him "Manish Jha (GDNI)", so the original dashboard aliased the two and excluded him. User confirmed (2026-11-15) Manish Jha appeared only in the combined report, not the monthly ones. Fix after the answer: remove the ALIASES entry in `src/features/supervisor/parse.ts`, update EXCLUDED and the Manish note in `public/legacy/supervisor.html`, re-run import.
