# Project Memory

## Current Status (2026-11-25)
All five dashboards (Part Life, Ancillary Vendors, Vehicle Hold for Parts, PO Dashboard, Supervisor Performance), Home, login and the admin Update data page work on localhost. The user says the features are nearly complete. Next: full testing pass, then going online (Phase 6, waiting for the user's accounts).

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
None open. Last done: test scripts moved into the repo (tests/browser, docs/TEST_PLAN.md) and these notes updated.

## Waiting on the user
- Next-phase choice (see Next Step)
- Login user list, later (TASK-502)
- Hosting domain record for `dashboard.kmtrans.in`, at deploy

## Decided 2026-11-15
- Data update: sync program on the PC + admin upload page (ADR-005)
- Vehicle model/year section kept (ADR-008)

## On hold
- TASK-103 GitHub and TASK-104 Supabase, paused by the user (2026-11-15). Code stays in local Git; data uses a local store (ADR-009).

## Phase 2 facts worth keeping
- Vehicle section rule (verified 1,765/1,765 rows vs original): jobsheets by In Date month, TAT = Completion Date − In Date, late = > 3 days, all JS types.
- Sandeep Kumar (GDNI) shown as a normal supervisor; no aliasing; only Upendra Singh excluded (ADR-010).
- ExcelJS normal loader takes minutes on these exports (~30k merged cells); `readRows` streams instead (~2 s).
- Jan–Oct combined report: ORM pending and breakdowns do not equal the sum of the monthly reports (snapshot values); jobs, red, >3 days do. The page's data check lists the differences.
- Original dashboard HTML converted to `public/legacy/supervisor.html` without its embedded data; it fetches `/api/supervisor`.

- Part Life uses the Supervisor Performance style (section rail `SectionRail.tsx`, header badges, 2nd KPI card highlighted via `.kpis`); its theme key `supDashTheme` is shared with the Supervisor page. On 2026-11-18 the user asked for the Ancillary page in the same style too: `public/legacy/ancillary.html` now has the same palette, left rail (its tabs), header badges, Filters card and highlighted 2nd KPI card, with the same theme key.
- After editing `globals.css` the dev server sometimes keeps serving old CSS on Windows: stop it, delete `.next`, restart.

- Vehicle Hold for Parts (`/part-awaiting`, ADR-021): data from `../Vehicle Hold For Parts` via `npm run import:part-awaiting`; page `public/legacy/part-awaiting.html` built from the user's PART_AWAITING_DASHBOARD.html. All four pages share the look and the top nav bar.

- PO Dashboard (`/po`, ADR-022): data from `../PO DATA` via `npm run import:po` (~10 s); page `public/legacy/po.html` from the user's PO DASHBOARD REF template. KML source still unknown.

- Home page (`/`, src/app/page.tsx): headline KPIs + one card per dashboard, read from the imported data on each visit (connection() + Suspense, Cache Components). Supervisor figures exclude Upendra Singh as on that page (ADR-010).

- Login (ADR-023): `/login` (src/features/auth), proxy in src/proxy.ts, accounts via `npm run user:add -- <name>` (creates AUTH_SECRET in .env.local; restart the dev server after the first one). Login styles are a global `login.css` with `lg-` classes because next.config's CSS rule breaks CSS modules.

- Update data (`/update`, ADR-024): admins upload/replace Excel into the dashboard folders (backups in `_old/`) and run the imports from the page; history in data/update-history.json. Roles admin/viewer via `npm run user:add -- <name> --admin|--viewer`.

- Changes 2026-11-24/25:
  - One PART AWAITING DATA file in `../Vehicle Hold For Parts` feeds Vehicle Hold, PO and Home (ADR-026).
  - Vehicle Hold page: cards above the filters (Average of TIME TAKEN first and green, this month, total vehicles held, total parts awaited, longest wait, 3+ day parts, vehicles on hold now); "Consumption band" section (part's 90-day usage from the PO Dashboard, clickable filter, %); large "N vehicles waiting" in Vehicles on hold now.
  - PO Dashboard: two pages (1: Vehicles on hold + order list, 2: Pending with suppliers + Rising demand), nav bar shows only those two, tall tables.
  - Part Life: KM filled card and all estimated/corrected labels removed from the page (the Excel download still has its KM CORRECTIONS sheet); Early failures shows KM reading next to Life.
  - Home: layout from DESIGN REF. FOLDER/layout ref..webp.
- User preferences: card labels "total parts awaited", "total vehicles held"; never label km readings as estimated/corrected on screen.
- CPKM = rate ÷ life (life = this km reading − previous). Per-vehicle cost/km: cost of every change from the 2nd fitment (1st = OEM) ÷ km of positive lives from the 2nd (ADR-027). Bad km readings: keep the agreed KM method (user, 2026-11-25). Part Life Excel: admins only (ADR-028).
- Import scripts read their folders from DATA_FOLDERS_ROOT when set (same as the Update page), so tests can run on a copy.
- This PC often has ~1 GB memory free: the dev server worker crashes ("Jest worker ... child process exceptions") and Claude Code stops background servers. Restart clean; ask the user to close Excel / tabs.

## Known Issues
- For the testing pass: Sandeep Kumar (GDNI) monthly jobsheets add up to 149 but the combined report says 150, so the unit test "jobsheet counts add up" will flag him; decide whether to accept that 1-jobsheet difference.
- The shell follows the system light/dark setting; the dashboard keeps its own theme switch.
- Ponytail's prompt hook is blocked by the Team account's security default; switch ponytail levels by asking Claude.

## Next Step
2026-11-26 (not committed yet): navy theme (ADR-031), landing zoom through the "o" (ADR-032), five stacking dashboard cards + snap to overview (ADR-033), KMT emblem in nav/banner, calmer dark mode. 2026-11-27: unslop polish (ADR-034) and the Insights row on Home (ADR-035) done; still not committed. Next: commit, then the testing pass before going online.
Second full testing pass done 2026-11-25 (all green). Next: Phase 6 (going online) once the user has GitHub / Supabase / Vercel accounts. Decided 2026-11-25: no "Undo upload"; KML file comes when its server is back up; team logins / supervisor role only when the user needs them; PO hold days count to today.

## Session 2026-11-27 (saved)
- Home: one small Insights card (first card in the dashboard grid), one figure at a time, every 5 s; pauses on hover/focus, pause button, dots; still with reduced motion. Figures: vehicles held, jobsheets, average turnaround, ancillary billed, average time to fulfil a part (Part changes removed by the user).
- Home button / logo go to /#overview = the "KM Trans Fleet Dashboard" headline (past the landing and the dashboard stack); ScrollToHash repeats the jump once the streamed overview exists. Opening "/" still starts with the landing.
- Trend (line) / Pattern (bar) buttons, top right: Vehicle Hold "Vehicles held, by month", Supervisor "Monthly trend", every Ancillary Monthly Trend chart. Not on "Daily hold vehicle for parts" or the Overview (user). Opens on the chart's original type; choice not remembered.
- Landing video: the frames already carry the KMT logo and name; a stale preview build drew them a second time. Rebuild the preview after landing changes. Landing skips frames not loaded yet (phone crash).
- Loose files not in Git on purpose: t.html, v.html, truck.mp4, ref.mp4 (video work), site/ (separate website prototype), .claude/.

## Session 2026-11-29 (saved)
- Brand/colour pass across all pages (ADR-037). Insights card: crossfade, per-month hover values, pauses off screen / hidden tab.
- Final check before deploy: lint, typecheck, 61 unit tests, Playwright 9/9, fullpass 47/47, login 43/43, load test clean. The e2e home-button test now accepts /#overview and targets the overview card (the freshness chips also link to Supervisor).
- The local server runs `next start` from a build: after any code change, stop it, `npm run build`, start again (building while it runs breaks its CSS). public/legacy files are read live.

## Session 2026-12-01 (saved)
- PO: Vendor lead time page (ADR-038), parts with several vendors grouped (fastest first, 2+ vendors filter), last received date; values centred in every PO list except part name / part no / vendor; ON ORDER shows "since <date> · N days". Vehicle Hold CSV download removed.
- Login: welcome can no longer be skipped by a stray click; emblem loader over the card while signing in; brand intro on Home after sign-in (ADR-039).
- Hosting on the office network (ADR-040): pm2 keeps the server up; firewall rule and staff accounts still to do (TASK-562/563). Third full testing pass green (TASK-555).
