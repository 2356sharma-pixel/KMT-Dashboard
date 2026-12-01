# Tasks

Work one task at a time: Implement → Mark complete → next. Testing is one combined pass later (see docs/RULES.md).

## Phase 0: Planning (done)
- [x] TASK-001 Product context (PRODUCT.md, via /impeccable init)
- [x] TASK-002 Project docs per Vibe Coding Guide
- [x] TASK-003 Git initialised

## Phase 1: Setup
- [x] TASK-101 Create Next.js + TypeScript + Tailwind app in this folder
- [x] TASK-102 Add lint, typecheck, test (Vitest) and Playwright scripts
- [ ] TASK-103 ⏸ ON HOLD (user, 2026-11-15) — Create GitHub repository and push (needs user's GitHub account)
- [ ] TASK-104 ⏸ ON HOLD (user, 2026-11-15) — Create Supabase project; fill `.env.local` (needs user's Supabase account)

## Phase 2: Supervisor Performance (vertical slice)
- [x] TASK-201 Parser: `master sheet.xlsx` month blocks → rows; unit tests against real file (Jan–Oct)
- [x] TASK-202 Parser: combined Jan–Oct report → totals; unit tests
- [x] TASK-203 Data store: local store done (ADR-009); Supabase tables `supervisor_monthly`, `supervisor_period`, `uploads` once TASK-104 resumes
- [x] TASK-204 Service + `GET /api/supervisor`
- [x] TASK-205 App shell: side menu, ☰ on phone, "Data last updated" badge
- [x] TASK-206 Supervisor page: existing HTML dashboard loads data from the API instead of embedded `DATA`
- [x] TASK-207 Vehicle model/year section (kept, ADR-008): parse Jobsheet Register + Vehicle Listing, join by vehicle number, serve to the page
- [x] TASK-208 Check totals against Excel; responsive check 375/768/1440; E2E test

## Phase 2b: Polish (needs user OK on colours)
- [x] TASK-209 Light-mode text contrast below WCAG AA 4.5:1 in the original design: warn #c07f0a on white 3.34, muted #757970 on page bg 3.64, bad #d4523b 4.14, ok #3f8a5a 4.20. Darken those light-mode tokens slightly; dark mode already passes.

## Phase 3: Part Life
- [x] TASK-301 KM engine: port km_reading.py (ADR-011) + its 4 test cases
- [x] TASK-302 Import: stream the six 91158 reports, register + Vehicle Listing from `../Part Life/FILE`, compute KM and life per part, write per-part files
- [x] TASK-303 API: part index, part events, Excel download (4 sheets)
- [x] TASK-304 Part Life page: part search (name or number) with every part's average life, filters (model, model year, vehicle, date), fitment summary, model+year averages, top 20, life by vehicle
## Phase 3b: Ancillary Vendors (ADR-019)
- [x] TASK-351 Import both sheets of the ancillary vendor evaluation master; repeats, placeholders, vendor names
- [x] TASK-352 Ancillary Vendors page — replaced by the user's Vendor Scorecard on live data (ADR-020)

## Phase 3c: Vehicle Hold for Parts (ADR-021)
- [x] TASK-361 Import the Vehicle Hold For Parts sheet (845/845 lines match the reference)
- [x] TASK-362 Vehicle Hold for Parts page: the user's Part Awaiting dashboard on live data, shared look
- [x] TASK-363 Cards above filters, this-month and on-hold-now cards, consumption band section (clickable)

## Phase 3d: PO Dashboard (ADR-022)
- [x] TASK-371 Import Stock Ledger, PO Register, R PARTS order lists and Part Awaiting
- [x] TASK-372 PO Dashboard page: the user's template on live data, shared look
- [x] TASK-374 One Part Awaiting file for Vehicle Hold, PO and Home (ADR-026); PO split into two pages
- [ ] TASK-373 KML pending orders: KML server is down; the user sends the file when it is back

## Phase 4: Data update
- [x] TASK-401 Admin upload into the dashboard folders, validation, history log (ADR-024)
- [ ] TASK-402 Sync program for the PC folder: watches `../supervisor`, sends changed master sheet, combined report, Jobsheet Register, Vehicle Listing
- [x] TASK-403 Admin "Update data" page (`/update`): files per folder, upload/replace, Update dashboard, history

## Phase 5: Login
- [x] TASK-500 Login page + local sign-in on every page and API (ADR-023)
- [ ] TASK-501 Move sign-in to Supabase before deploy: accounts out of data/users.json (Vercel cannot write files) and the wrong-password lockout counts into the database (Vercel runs many server copies, an in-memory count keeps resetting). Blocking for go-live.
- [~] TASK-502 Roles: admin / viewer done (ADR-024); supervisor role linked to a name still to do; user list from user
- [ ] TASK-503 Row-level security + server-side checks; supervisor sees only own figures
- [ ] TASK-504 Auth tests (incl. supervisor cannot see another supervisor)

## Phase 5b: Full testing pass (before deploy, or when the user asks)
- [x] TASK-551 Lint, typecheck, unit (51) and browser pass (44 checks: 7 pages × PC/phone × light/dark, roles, uploads); failures fixed (2026-11-23)
- [~] TASK-552 SECURITY reviewed and updated; one hold file done (ADR-026); no "Undo upload" (user keeps the upload button as is); supervisor role when needed
- [x] TASK-553 Browser test scripts in the repo (tests/browser: setup, fullpass, login, load); e2e spec signs in
- [x] TASK-555 Third full testing pass (2026-12-01): lint, typecheck, unit 63/63, browser 47/47, login 43/43, XSS, Playwright 9/9, npm audit 0; sign-in checked over the PC's network IP
- [x] TASK-554 Second full testing pass (2026-11-25): lint, typecheck, unit 52/52, browser 46/46, login 38/38, Playwright 9/9, load test clean; fixed: PO import needed the hold file named "PART AWAITING…", hold cards' sub-lines above the number

## Phase 5c: Office-network hosting (ADR-040)
- [x] TASK-560 Sign-in over plain HTTP on the office network (ALLOW_HTTP_LOGIN=1 in .env.local)
- [x] TASK-561 Server kept running with pm2, starts with Windows
- [ ] TASK-562 Network set to Private + firewall rule for port 3000 (needs an administrator). Fixed IP not needed: the link uses the PC name http://MAINTENANCE1:3000 (ADR-042)
- [ ] TASK-563 Staff accounts (`npm run user:add -- <name>`) — later, when the user asks

## Phase 6: Deploy online — SET ASIDE (user, 2026-12-01, ADR-041: office network only) (online, ADR-025; Vercel free plan, ADR-029; waiting for the user's GitHub / Supabase / Vercel accounts)
- [ ] TASK-600 Move data + logins to Supabase; sync program on the office PC (publishes data, picks up online uploads)
- [~] TASK-601 Security review (SECURITY.md checklist): done for office-network hosting 2026-12-01 (tests/browser/security.cjs 27/27); Supabase parts wait for TASK-600
- [ ] TASK-602 Code review (/ponytail-audit, /impeccable audit)
- [ ] TASK-603 Vercel preview deploy + QA on PC and phone
- [ ] TASK-604 Production deploy, `dashboard.kmtrans.in`
- [ ] TASK-605 Production QA, uptime monitoring, database backups
