# Tasks

Work one task at a time: Implement → Test → Review → Mark complete → next.

## Phase 0: Planning (done)
- [x] TASK-001 Product context (PRODUCT.md, via /impeccable init)
- [x] TASK-002 Project docs per Vibe Coding Guide
- [x] TASK-003 Git initialised

## Phase 1: Setup
- [ ] TASK-101 Create Next.js + TypeScript + Tailwind app in this folder
- [ ] TASK-102 Add lint, typecheck, test (Vitest) and Playwright scripts
- [ ] TASK-103 ⏸ ON HOLD (user, 2026-11-15) — Create GitHub repository and push (needs user's GitHub account)
- [ ] TASK-104 ⏸ ON HOLD (user, 2026-11-15) — Create Supabase project; fill `.env.local` (needs user's Supabase account)

## Phase 2: Supervisor Performance (vertical slice)
- [ ] TASK-201 Parser: `master sheet.xlsx` month blocks → rows; unit tests against real file (Jan–Oct)
- [ ] TASK-202 Parser: combined Jan–Oct report → totals; unit tests
- [ ] TASK-203 Data store: local store first (ADR-009), Supabase tables `supervisor_monthly`, `supervisor_period`, `uploads` once TASK-104 resumes
- [ ] TASK-204 Service + `GET /api/supervisor`
- [ ] TASK-205 App shell: side menu, ☰ on phone, "Data last updated" badge
- [ ] TASK-206 Supervisor page: existing HTML dashboard loads data from the API instead of embedded `DATA`
- [ ] TASK-207 Vehicle model/year section (kept, ADR-008): parse Jobsheet Register + Vehicle Listing, join by vehicle number, serve to the page
- [ ] TASK-208 Check totals against Excel; responsive check 375/768/1440; E2E test

## Phase 3: Part Life
- [ ] TASK-301 Parser for Vehiclewise Spare Detail files; define "part life" (KM between replacements per vehicle) with user
- [ ] TASK-302 Tables + service + API
- [ ] TASK-303 Part Life page following DESIGN.md
- [ ] TASK-304 Tests + responsive check

## Phase 4: Data update
- [ ] TASK-401 `POST /api/upload` with secret key, validation, `uploads` log
- [ ] TASK-402 Sync program for the PC folder: watches `../supervisor`, sends changed master sheet, combined report, Jobsheet Register, Vehicle Listing
- [ ] TASK-403 Admin "Upload data" page (any PC/phone), shows upload history

## Phase 5: Login
- [ ] TASK-501 Supabase Auth login page
- [ ] TASK-502 Roles: admin / supervisor (linked to supervisor name); user list from user
- [ ] TASK-503 Row-level security + server-side checks; supervisor sees only own figures
- [ ] TASK-504 Auth tests (incl. supervisor cannot see another supervisor)

## Phase 6: Deploy
- [ ] TASK-601 Security review (SECURITY.md checklist)
- [ ] TASK-602 Code review (/ponytail-audit, /impeccable audit)
- [ ] TASK-603 Vercel preview deploy + QA on PC and phone
- [ ] TASK-604 Production deploy, `dashboard.kmtrans.in`
- [ ] TASK-605 Production QA, uptime monitoring, database backups
