# Test Plan

## Data parsing (unit)
- Master sheet: finds every month block (Jan–Oct), 11 columns each, skips `Grand Total :-` rows.
- Per-month sums of No of Vehicles, ORM Pending, Red Jobs, Jobs >3 Days equal that month's Grand Total row.
- TAT text `3 Days 0 : 33` → 4353 minutes; `2 Days 19 : 8` → 4028 minutes.
- Percent text `28.01 %` → 28.01.
- Combined report: 11 supervisors + Grand Total; values match the file exactly.
- A sheet with a missing column, renamed header or extra title rows is rejected with a clear error, not half-loaded.

## Supervisor Performance (E2E)
- Page shows every supervisor and month from the latest upload.
- KPI and table values match `master sheet.xlsx` and the combined report.
- Supervisor and period filters change the charts and table.
- Excluded supervisors stay excluded.
- "Data last updated" shows the latest upload time.
- Loading, empty and error states appear when data is slow, empty or fails.

## Part Life (E2E)
- Pick a part: KPI cards, fitment tables and Excel download load (fullpass.cjs).

## Data update
- Valid master sheet upload replaces the data and logs who/when.
- Wrong file type, oversized file, or wrong layout is rejected; existing data is untouched.
- Upload without the secret key / admin login is refused.

## Authentication (after Phase 5)
- User can log in; wrong credentials show an error.
- Logged-out users cannot open any dashboard page or API.
- Supervisor sees only their own figures, in pages and in API responses.
- Admin sees all supervisors.

## Responsive
Test at: 375px, 768px, 1440px (and 390px phone in fullpass). No horizontal page scroll; the top bar's Home button leads back to Home.

## Commands
`npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · `npx playwright test`

## Browser tests on a test copy (tests/browser)
They never touch the real data, folders or accounts.
1. `npm run build`
2. `node tests/browser/setup.mjs` — copies `data/` (without real accounts) and the Vehicle Hold + PO DATA workbooks to `<temp>/kmt-e2e`, adds test accounts `e2e-admin` / `e2e-viewer`, and prints the server command.
3. Start the printed command (Git Bash): `DATA_DIR=… DATA_FOLDERS_ROOT=… AUTH_SECRET=… npx next start -p 3100`
4. Run:
   - `node tests/browser/fullpass.cjs <test dir>` — every page × desktop/phone × light/dark, inside checks (Ancillary tabs, Part Life part + Excel, PO pop-up and two pages, Vehicle Hold cards and consumption bands), Home figures vs each dashboard, admin upload/update/history, viewer limits, log out. Screenshots in `<test dir>/shots`.
   - `node tests/browser/login.cjs <shots dir>` — login page in Chrome, Edge, Firefox, WebKit, all sizes, keyboard, accessibility (axe), simulated sign-in replies.
   - `node tests/browser/load.mjs` — load test on :3100.
   - `node tests/browser/security.cjs [http://<pc-ip>:3100]` — security probes: headers, sessions, upload abuse, real lockout (start the test server with `-H 0.0.0.0` to pass the PC address; locks the test accounts for 10 minutes, so run it last or restart the test server).
   - `node tests/browser/xss.cjs <test dir>` — attack test: harmful Excel text in PO data must show as text and never run (changes the test copy; run setup again after).
   - `npx playwright test` — the Supervisor spec (set `DATA_DIR` to the test copy's data; signs in as `e2e-admin`).
5. Stop the server and delete `<temp>/kmt-e2e`.
