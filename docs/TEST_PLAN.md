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
- Defined after TASK-301 agrees what "part life" means.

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
Test at: 375px, 768px, 1440px. Menu becomes ☰ at phone width; no horizontal page scroll.

## Commands
`npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · `npx playwright test`
