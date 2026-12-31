# Architecture Decisions

## ADR-001 Hosted web app, reachable from PC and mobile
Decision: online web app, not an office-only or desktop tool.
Reason: everyone must open it from their own PC and phone (user, 2026-11-05).

## ADR-002 Stack: Next.js + TypeScript + Tailwind + Supabase + Vercel
Decision: use the Vibe Coding Guide's recommended stack.
Reason: user asked to follow the guide. Supabase covers database, login and row-level security for "supervisor sees own figures" in one service; Vercel hosts Next.js with preview deploys.

## ADR-003 Reuse the existing Supervisor dashboard HTML
Decision: serve `SUPERVISOR PERFORMANCE DASHBOARD.html` inside the app and replace only its embedded `DATA` with an API call.
Reason: it already does the job (KPIs, trend, ranking, TAT gauge, matrix, filters, themes). Rebuilding it in React adds work and risk with no user benefit. Revisit only if it blocks login or mobile layout.

## ADR-004 Master Excel files are the source of truth; no Google Sheets
Decision: the team keeps updating `master sheet.xlsx` and the combined report on the PC; the app stores parsed copies in Supabase.
Reason: user prefers working in their PC folder; Google Sheets dropped (2026-11-05). ERP has no API.

## ADR-005 Data reaches the server via a sync program, with an upload page as backup
Decision: a small program on the user's PC watches the folder and sends changed files to `POST /api/upload`; an admin upload page is the backup.
Status: **confirmed by user 2026-11-15** (sync program and upload page both).
Reason: dashboard stays online when the PC is off; the PC only needs to be on when data is updated.

## ADR-006 Login built last
Decision: build pages first, add Supabase Auth before deploying.
Reason: user's choice (2026-10-27). Until then the app must not be shared with supervisors.

## ADR-007 Company data stays out of Git
Decision: app lives in `fleet-dashboard/`; Excel data folders stay next to it, outside the repository. Test fixtures use the real files by path, not copies in the repo.
Reason: the repository will be on GitHub; operational and personal data (driver names) must not be.

## ADR-008 Keep the vehicle model / model year section
Decision: keep the existing dashboard's vehicle model and model-year breakdown.
Reason: user's choice (2026-11-15). Consequence: the sync program and upload page also accept `Jobsheet Register [4186].xlsx` and `Vehicle Listing.xlsx`, and the app joins them by vehicle number to get model and year per supervisor and month.

## ADR-009 Local data store until Supabase (temporary)
Decision: while TASK-104 is on hold, parsed data is stored in a local, gitignored `data/` folder (JSON) behind `src/services/`. Pages and APIs only call the services, so switching to Supabase later changes `src/services/` only.
Reason: user paused GitHub and Supabase setup (2026-11-15); building should not wait on them.
Limit: works on localhost only. Supabase (or another hosted store) is required before deploying, since Vercel keeps no files.

## ADR-010 Show Sandeep Kumar (GDNI) as a normal supervisor
Decision: no name aliasing; Sandeep Kumar (GDNI) is shown like any other supervisor. Only Upendra Singh (Gidhani) stays excluded.
Reason: user's decision (2026-11-15). The original dashboard renamed Sandeep Kumar (GDNI) to Manish Jha (GDNI) because the old Jan–Sep combined report used that name, and hid him as "left the company". The Jan–Oct files only say Sandeep Kumar (GDNI) (Jan 47, Feb 77, Oct 25; combined 150), and the user confirmed Manish Jha appeared only in the old combined report.

## ADR-011 Part Life KM method = the user's km_reading.py
Decision: missing and impossible KM readings are filled exactly as `../Part Life/km_reading.py` ("the agreed method") does, ported to TypeScript in `src/features/part-life/km.ts`. Its four test cases are the acceptance tests.
Reason: the user wrote and agreed the method (2026-11-16); the import runs in Node and the PC has no pandas/numpy.
Port differences (same results): identical (date, km) readings are merged and conflict counts updated after each removal instead of rebuilding the full matrix, because six years of all parts gives thousands of readings per truck.

## ADR-012 Part Life covers every spare name, with Excel download
Decision: all spare names in the 91158 reports (2021 to Oct 2026), including services and consumables. KM pool uses the Jobsheet Register in `../Part Life/FILE` (user's choice). The dashboard offers a per-part Excel download with the four sheets from the user's method document.
Reason: user's answers (2026-11-16). There is no Part Number column; part numbers are inside spare names, so one search box matches name or number.
Storage: one JSON file per spare in the local store (ADR-009), loaded only when that part is selected; an index file lists all parts with their overall averages.

## ADR-013 KM pool = every part of the truck
Decision: missing KM is filled from every bill reading of that truck (any part) plus the Jobsheet Register, as in the user's first method document.
Reason: user's choice (2026-11-16). More readings give closer before/after points. km_reading.py's own test used one part's readings, so two agreed cases change: 1995RJ47GA 08-01-2021 = 149,173 (truck rate R from all readings) and 2335RJ47GA 05-09-2025 = 314,889 (a closer good reading on 29-08-2025 11:02).

## ADR-014 Part Life views follow the user's reference workbook
Decision: the dashboard and Excel download reproduce `../Part Life/FILE/CLUTCH_PLATE_LIFE_VEHICLEWISE 380 DIA.xlsx`: average life at every fitment (FIRST LIFE … + ALL CHANGES (2ND ONWARDS)), model + model year averages, top 20 (most fitments, then total amount = sum of rates), life by vehicle with fitment blocks side by side and branch per fitment, plus a KM CORRECTIONS sheet.
Definitions taken from its formulas: a life counts only if positive and its km and the previous km are above 0; avg cost/km per fitment = average of rate ÷ life; top-20 cost/km = total amount ÷ km from the 2nd fitment.
Check (2026-11-16, changes up to 19-09-2026): 1,515 vehicles as in the reference; fitment averages within ~1% except the fifth life (56,587 vs 71,339), where the reference contains an impossible reading the KM method rejects.

## ADR-015 Labour lines are not parts
Decision (user, 2026-11-16): not parts, and no part life: every line booked as Workshop Maintenance, and any name with a labour word: O/F, Open/Opening & Fitting, Change(d), Labour, Charge(s), Removal / Installation / Refitment / R and R / Replacement, Repair(ing) (not "Repair Kit"), Overhaul, Fitting, Checking, Setting, Service, General Jobs, Accident (accident repair / accident vehicle repair). A name with a part number or store bin code (e.g. A2-06-F5) always stays a part. Labour km readings still feed the KM pool. Rule: `isLabour` and `LABOUR_NATURE` in `src/features/part-life/types.ts`. Also "FLT" (outside repair jobs) and "Over hauling" spelled with a space, plus 22 exact names the user marked "L" in `../PART NAME LIST.xlsx` (2026-11-16; list `MARKED_LABOUR`). After this, 8,351 parts remain.

## ADR-016 Part list = store items from the Stock Summary Statement
Decision: Part Life lists only the items in `../Part Life/FILE/Stock Summary Statement [4184].xlsx` (store items issued to vehicles, 01-01-2021 to 31-10-2026). Part name = its Name; part number = its Code, plus Alias values that look like numbers. 91158 spare lines are matched to an item by name, ignoring case, spacing and punctuation; several spellings of one item merge into one part. Names that are not store items (outside purchases, job work) are not listed; their km readings still feed the KM pool. Workshop Maintenance lines are never part changes; the user's "L" names stay excluded.
Reason: user (2026-11-16): "from this file you can take part name and part number at the same time; this list is only of those items which were issued to vehicle", and chose "only stock items". Example: 278609145810 = REDUCER HOSE BS3/4 A1-04-K3, whose name carries no number.
Supersedes the name-word labour rules of ADR-015 for listing (they remain in the code for reference).

## ADR-018 Back to the same-day double-entry rule
Decision: ADR-017 (GDS/GGS + JS within 2 days) is withdrawn. As in km_reading.py, lines of the same part on the same vehicle on the same day count as one change; the line with a real km reading wins, then the higher rate.
Reason: user (2026-11-17): "do as we are doing previously".

## ADR-019 Ancillary Vendors dashboard
Decision: new page `/ancillary` from `../ANCILLARY/ANCILLARY VENDOR EVALUATION MASTER.xlsx` (both sheets: ancillary items with serial no., and injectors), imported with `npm run import:ancillary`.
- Repeat job: the same unit (serial no.; injectors: the same vehicle) sent again within 90 days of the earlier job's completion, or the issue says REPEAT. It counts against the vendor who did the earlier job ("came back").
- Amounts of ₹10 or less are placeholders: the job counts, the amount is left out of cost averages.
- Short vendor names in the injector sheet map to the full name used most for that first word (PANJWANI → PANJWANI DIESELS - JAIPUR, ARORA → ARORA DIESELS & TURBOCHARGER, JPR); "ARORA DIESELS (NEW)" stays its own vendor.
- Lead time = completion − in date; dates typed as dd/mm/yyyy or dd.mm.yyyy are read; a completion before the in date gives no lead time. Supervisor spellings merged (ANSUHMAN → ANSHUMAN, SURESH JI → SURESH).
Reason: user asked for a vendor evaluation dashboard (2026-11-18) and approved this plan.

## ADR-020 Ancillary Vendors = the user's Ancillary Vendor Scorecard, on live data
Decision: the `/ancillary` page is the user's `../ANCILLARY/Ancillary_Vendor_Scorecard.html` (11 tabs, weighted vendor score) kept as-is in `public/legacy/ancillary.html`, with its built-in data replaced by `/api/ancillary`. Supersedes the page built under ADR-019 (its own calculations were removed; the page computes everything itself).
- `npm run import:ancillary` builds the page's data from both sheets of the vendor evaluation master + Vehicle Listing, with the sample's rules: categories from the item name, vendors by first word (Arora NEW = Arora), "NOT REPAIRED" amounts = not repaired, ₹1 = rework, REPEAT in the issue = rework, issue tags, model family. Checked: all 764 jobs in the sample come out identical.
- Hard-coded months in the sample now follow the data: month list, period text, "latest vs previous" comparisons use the last two full months, the 2026-only year check became "within a year of the latest in-date".
- Kept from the sample: Shekhawati inactive from 2026-08-01; score weights and anchors.
Reason: user chose option A (2026-11-18): "make this type of dashboard, do not change UI of current dashboard".
- Updated 2026-11-21 from the user's revised scorecard: comebacks for ancillary units match on serial + category (units float between trucks), injectors still on vehicle + category; Monthly Trend tables show the count behind each figure.

## ADR-021 Vehicle Hold for Parts = the user's Part Awaiting dashboard, on live data, in the shared look
Decision: the `/part-awaiting` page is the user's `../Vehicle Hold For Parts/PART_AWAITING_DASHBOARD.html` in `public/legacy/part-awaiting.html`, with its built-in data replaced by `/api/part-awaiting` and its look changed to the shared Supervisor style (nav bar at the top, header badges, Filters card, highlighted 2nd card, shared theme). Its calculations and filters are unchanged.
- `npm run import:part-awaiting` reads the one .xlsx in that folder: blank rows dropped, spaces trimmed, Excel and text dates (day/month/year; a date typed twice in a cell uses the first). Checked: all 845 part lines identical to the reference's data, and the headline figures match.
- 2026-11-23: the folder now holds PART AWAITING DATA.xlsx; the import reads **every register sheet**: the main register, Sheet1 (newer entries) and Sheet2 (entries without part no.) — user's choice, filling blank model / year / OEM from the workbook's VEHICLE SHEET and OEM SHEET; days taken worked out from the dates when blank. New section "Vehicles on hold now" = lines without a fulfilment date, days to today.
Reason: user added the folder and reference dashboard (2026-11-19) after asking for the same UI on every page.

## ADR-022 PO Dashboard from the PO DATA folder, the user's template in the shared look
Decision: `/po` is the user's `../PO DATA/PO  DASHBOARD REF..html` (design/template only) in `public/legacy/po.html`, data from `/api/po`, shared look with the top nav bar. `npm run import:po` builds every figure from the four Excel files:
- Stock Ledger [4182]: stock = closing balance; usage = Material Issue + Soft Issue + Material Trip Advance; 3-month = last 90 days to the ledger end, 30-day likewise; 15-day need = 3-month ÷ 90 × 15; order qty = need − stock (negative stock as 0), rounded up; supplier = party on the latest Material MRN. Part numbers lose the ERP's doubled group prefix (as in Part Life).
- Bands: no 3-month usage = NON-MOVING; used with stock ≤ 0 = CRITICAL; else days of cover (stock ÷ daily usage) < 15 HIGH, < 30 MEDIUM, else LOW. Trend: < 3 used = too few to judge; last 30 days ≥ 1.5× the monthly rate = RISING, ≤ 0.5× = FALLING, else STEADY.
- R PARTS: the dated order book plus the lists headed "DATE:-dd/mm/yyyy" give the last order date; status = NO ORDER / PENDING (nothing received since) / PART RECEIVED (received < ordered) / RECEIVED.
- PO_Register [4618]: open lines (balance > 0) are the KMT pending orders; net qty = order qty − pending. KML: no source yet (shows none).
- Part Awaiting: open entries (no fulfilment date) = vehicles on hold; per part, times awaited and vehicles.
Reason: user added the folder and template (2026-11-21); rules read from the template's figures (calculation reference only, ADR on offline files = design only).

## ADR-023 Login now with local accounts; Supabase Auth later
Decision: every page, the dashboards in `public/legacy` and every API need sign-in (`src/proxy.ts`, plus a check inside each data API). Accounts live in `data/users.json` (scrypt hashes, git-ignored), added with `npm run user:add -- <username>`; sessions are an HMAC-signed HttpOnly cookie (12 h, or 30 days with "Keep me signed in") keyed by `AUTH_SECRET` in `.env.local`. 5 wrong tries lock an address for 10 minutes. The login screen follows the user's recordings (DESIGN REF. FOLDER): greeting intro, spinning/tilting text rings, centre Login button, zoom-and-fade into the Sign in card; less motion when the device asks for it.
- Hardened after testing (2026-11-23): wrong tries are counted per address AND per username (the address header can be faked); unknown usernames take as long as wrong passwords; pages may only be framed by this site; no X-Powered-By. Tested in Chrome, Edge, Firefox, WebKit, 8 screen sizes, keyboard only, axe, reduced motion, every sign-in result, slow 3G.
Reason: user asked for the login page (2026-11-23) while Supabase is still paused (ADR-009). Replace `src/services/userStore.ts` and `src/lib/auth.ts` with Supabase Auth before deploying (TASK-501); roles stay TASK-502/503.

## ADR-024 Data updates: the folders stay the source; admins update from the website too
Decision: each dashboard's Excel files live in its folder next to the project (the import reads only that). Two ways to change them, same result:
1. Edit or replace files in the folder on this PC, then press **Update dashboard** on `/update` (or run the import command).
2. An **admin** uploads an .xlsx on `/update`: it is saved into that folder (a replaced file moves to the folder's `_old/` backup, never deleted), then **Update dashboard** runs the import.
Imports run one at a time (Part Life needs GBs of memory); a failed import keeps the previous data; every upload and update is logged with who and when (`data/update-history.json`). Accounts have roles: admin (update data) and viewer (look only); the first account counts as admin; `npm run user:add -- <name> --admin|--viewer`. Upload checks: admin, same-site request, .xlsx name and real workbook content, ≤ 100 MB, replace only a file listed for that folder.
Limit: works while the server runs on the PC with the folders. Online hosting needs the uploads stored in Supabase (Phase 6).
Reason: user's choice (2026-11-23): "either I change the data in the dashboard folder or the admin uploads Excel on the website".

## ADR-025 Going online; the office PC stays the update station
Decision (user, 2026-11-23): the dashboard goes online. Plan: the website (Vercel) reads finished data and logins from Supabase (region Mumbai). Imports keep running on the office PC next to the data folders (Part Life needs ~5 min and GBs of memory, beyond a web host), and a sync program sends the finished data to Supabase. Admin uploads on the online Update data page go to Supabase Storage; the PC picks them up, files them in the folder, runs the import and publishes. If the PC is off, updates wait; the site shows the last data.
Needs from the user: GitHub, Supabase and Vercel accounts (Vercel free plan is non-commercial: company use needs Pro), and DNS for the chosen address.
Limits: free Supabase storage caps files at 50 MB, so Part Life reports (~70 MB) are updated in the folder on the PC unless on a paid plan.

## ADR-026: One Part Awaiting file for both dashboards (2026-11-24)
The PART AWAITING DATA workbook lives only in `../Vehicle Hold For Parts`. The PO import reads it from there (the old PO DATA copy moved to `PO DATA/_old`), and `import:part-awaiting` also runs `import:po`, so one upload updates Vehicle Hold, PO and the Home page together. PO now counts open holds dated after the stock ledger's last day too (days held never below 0).

## ADR-027: Per-vehicle cost / km counts from the 2nd fitment (2026-11-25)
The 1st fitment is the OEM part (user). Per vehicle, total amount and km covered both use the same changes: 2nd fitment onwards, positive lives only. Before, the total amount included the 1st fitment's rate, so a vehicle's cost / km showed too high (3602RJ47GA clutch plate: ₹0.143 → ₹0.123 per km). Affects the Top 20 vehicles table, the vehicle pop-up's total cost and the Excel TOP 20 VEHICLES sheet. Cost includes changes from the 2nd fitment whose life is 0 or less (wrong km on the bill, part still bought; option B, user 2026-11-25); km counts positive lives only. Bad km readings keep the agreed KM method (no change).

## ADR-028: Part Life Excel download for admins only (2026-11-25)
The workbook (with its KM CORRECTIONS sheet) downloads only for admins: the API returns 403 to viewers and the page hides the button.

## ADR-029: Vercel free (Hobby) plan (2026-11-25)
The user chose Vercel's free plan (told that Hobby is for non-commercial use and Vercel may stop a commercial site; switching to Pro later is one click, same address). Supabase free plan (Mumbai): data ~71 MB fits; a project idle 7 days pauses. Vercel accepts ~4.5 MB per request, so Excel uploads go straight to Supabase Storage; imports stay on the office PC (ADR-025).

## ADR-031: White + container-navy theme, matching the K M Trans website (2026-11-26)
The user asked for the website's look on the dashboard. Every green of the old theme was swapped one-for-one for its navy/blue equivalent (tokens in `src/app/globals.css`, the login screen, and the token blocks of the four `public/legacy` dashboards); layout, components and motion are unchanged. Semantic colours stay: good is green (`--ok`; dark `#7fd6a0` instead of the old lime accent), warn amber, bad red. Font unchanged (system Inter stack). Table in DESIGN.md.

## ADR-032: Landing screen after sign-in, zoom through the "o" (2026-11-26)
The Home page opens with a full-screen navy landing, `src/features/landing/Landing.tsx`: "Move the Extraordinary." with a stretched "o" (light-blue outline) that is a window onto the Tata truck video (95 WebP frames copied from the K M Trans website into `public/landing/`, KMT livery painted on a canvas). At rest the "o" shows only the background navy; scrolling zooms through it (motion from the user's reference recording) while the video fades in, so the small "o" gives a glimpse and the growing "o" reveals the truck, which ends filling the screen width; then it fades into the dashboard below. The end zoom is computed from where the "o" sits, so no outline stays on screen. The zoom plays over ~3.2 screens of scrolling, about 1 s longer than first built (user, 2026-11-26). The website's track-shipment bar is not part of it. The landing pins inside Home's scroll box (`data-scroll`, sized with container units). With reduced motion it is a still screen with no zoom. The assets are behind sign-in like everything else (proxy).
Reason: user's choice (2026-11-26): "when we open through login it will be our landing page", land on the dashboard home, truck video inside the "o".

## ADR-033: The five dashboards as stacking cards between the landing and the overview (2026-11-26)
After the landing zoom, Home shows "Five dashboards. One place.": one card per dashboard (Part Life, Vehicle Hold, Ancillary, PO, Supervisor) that stack on each other while scrolling, like the K M Trans website's fleet cards; then the overview (banner, KPIs, cards) follows unchanged. Cards reuse the overview cards' figures (no extra data loading); pure CSS sticky inside Home's scroll box. Centred (max 1040px), ~330px tall; as a card is covered it shrinks a little and dims (scroll-linked, `src/features/landing/StackMotion.tsx`; off with reduced motion) so the pile reads as a deck (user: centred, not full length, smooth). The stack is pulled up under the landing's last screen (`-mt-[100cqh]`) and the landing fades out over it, so there is no blank screen between the truck and the cards. Home's scroll box snaps (proximity only) to the start of the overview, so stopping near the end of the stack lands on a whole overview instead of half a card or a cut-off banner; scrolling elsewhere stays free. The banner moved inside `Overview` so the stack and the overview load together.
Reason: user's request (2026-11-26).

## ADR-034: Unslop polish (2026-11-27), an approved exception to ADR-020
The user ran the unslop review (skill by Damir Sokolovsky, CC BY 4.0) and asked for all its changes, including inside the legacy dashboards (look only; every calculation unchanged). Kept on purpose: the "Move the Extraordinary." headline (user's choice), the navy/white palette, the motion, the login rings, PO band colours, Part Life's highlighted KPI.
- Landing: plain "K M Trans Logistics · Repair Store Gidhani" line instead of an uppercase pill; normal-case scroll hint; flat navy (no radial glow); headline weight 600.
- Home: logo watermark only on the banner (not on the stack cards); no navy highlight on the overview KPI row; "Live" pills removed (only "No data" shows when an import is missing); text sizes on a 12/13/14 scale; on-grid gaps.
- Ancillary: dead background-blob and brown-avatar styles deleted; "Quality pulse" arc = first-time-right in one colour, with job share by vendor as a thin bar under it (same vendor colours and tooltips); "Comeback" label in sentence case; decorative "···" menus removed.
- Supervisor: initials circles neutral with the supervisor's chart colour as a thin ring (still the chart legend); pointing at a chart line brings it forward and dims the others.
- All dashboards: header facts (period, data updated, TAT standard, store) are plain muted text; only the dark-mode button stays a pill.
The Insights row followed as ADR-035.

## ADR-035: Insights row on the overview (2026-11-27)
Between the headline figures and the dashboard cards (cards kept, user's choice), Home shows five month-by-month lines: vehicles held for parts (large), jobsheets, average turnaround (weighted by jobsheets), ancillary repairs billed, part changes. Rules: full months only (a first month that starts after the 1st and a still-running last month are left out, so they cannot fake a rise or fall); zero-based scales; latest value + change vs the month before; green/red only where lower is better (holds, turnaround, cost). Same data and exclusions as the dashboards (Upendra Singh excluded, ancillary amounts ≤ ₹10 left out of money). Maths in `src/features/insights/monthly.ts` (tested), cards in `InsightCard.tsx` (server-drawn SVG). The Part Life import now stores `changesByMonth` in its index (today's index was filled with the same rule: 70 months, total = all 1,265,393 changes). No PO chart: PO keeps no history. Also added the `--ok` colour token the design table already listed.

## ADR-036: Landing video = daylight highway clip (2026-11-27)
The landing's "o" now opens onto the user's Flow clip of a KMT Tata truck on a daylight highway (logo already on the trailer), replacing the studio clip. 95 WebP frames, 1280×720, 12 fps, in `public/landing/frames` (≈4.9 MB, was 3 MB); no blended frames (a cross-faded loop seam showed the logo twice), the clip restarts from frame 0 each time it appears in the "o"; Gemini star and "Veo" marks painted out only inside two small boxes (a whole-corner mask smeared the bumper). Drawn as is, filling the screen: no "lighten" blend and no painted livery. Frame URLs carry `?v=road` (names reused). Chosen after a side-by-side preview (user, 2026-11-27).

## ADR-030: Security pass before going online (2026-11-25)
- Secrets: none in Git or its history; AUTH_SECRET only in .env.local, read on the server only; data/ and Excel files ignored by Git.
- Third-party code: npm audit 0 vulnerabilities (npm audit fix; uuid pinned to ^11.1.1 via overrides, used by exceljs).
- Access control: every API checks the session; Update data and the Part Life Excel check admin. currentUser() now also needs the account to exist with the same password (session carries a password version), so removing an account or changing its password signs it out at once; Home checks it too. Old sessions from before this change need one new sign-in.
- Input handling: the legacy dashboards build HTML from Excel text, so the four dashboard APIs swap < > " ' for look-alikes (src/lib/safeText.ts); tests/browser/xss.cjs proves a planted payload shows as text. Uploads, update ids, login and filters were already validated.
- Headers: CSP adds object-src 'none', base-uri 'self', form-action 'self'; Permissions-Policy blocks camera, microphone, location, payment. Script CSP not tightened (legacy pages use inline scripts).

## ADR-037: One brand look on every page (2026-11-29)
- Top bar: navy, KMT emblem, and a dashboard switcher (Overview · Part Life · Vehicle Hold · Ancillary · PO · Supervisor); the page you are on is the white pill. Replaces the lone Home button.
- Every page header is the same navy band with the emblem watermark: `Hero` in src/components/ui.tsx (Home overview, Part Life, Update) and public/legacy/kmt-brand.css (the four HTML dashboards, linked last in each). The rail logo is the emblem everywhere.
- One theme button per page: the header Dark mode buttons are hidden; the side-rail button stays. Home keeps its one button in the overview header.
- Each dashboard has a Home colour: Part Life #2f6fe4, Vehicle Hold #d9822b, Ancillary #0f9b8e, PO #d64561, Supervisor #5b5bd6. Light mode: tints on Home only. Dark mode: page #070a11, cards #172033, lines 14% white on every page; headline boxes cycle the five colours (tint + border), panels get a border in the page's colour.
- Home: navy behind the dashboard stack and the overview header (continuing the landing), mini monthly bars on the stack cards, side rail to jump between stack cards (xl+), data-freshness chips (green ≤7 days, amber ≤30, red after), headline figures link to their dashboards.
- Login: two-panel card (navy brand side + form); rings sized to fit the window (84vmin, letters may overflow the SVG box).
- The emblem PNG (/landing/kmt-emblem.png) is open without sign-in (src/proxy.ts) so the login screen can draw it; it is the public company logo.

## ADR-038: Vendor lead time on the PO Dashboard (2026-11-30)
Lead time = Last MRN Date − PO Date, in days, for every PO Register line that has a Last MRN Date (partly received lines count with their latest receipt; a receipt dated before its PO is skipped as a typing error). The import stores overall, per-vendor and per part + vendor figures (count, average, median, fastest, slowest; parts also last received (MRN) date) in po.json `lead`; maths in `leadTimes()` (src/features/po/parse.ts, tested). Shown on PO page 2 as its own section under Pending with suppliers: search, sortable columns, click a vendor to list its parts. The page's duplicate Page 1 / Page 2 buttons were removed; the top bar switches pages.

## ADR-039: Brand intro after sign-in (2026-12-01)
From the user's reference DESIGN REF. FOLDER/ref.5.mp4. After a sign-in that lands on Home: navy screen, the KMT emblem rides in from the left with a light sweep across it, wipes away bottom first, then the two halves part from a lit centre line onto the landing (~2.7 s). The 0-100 % counter was dropped (user, 2026-12-01). Pure CSS (globals.css `.kmt-intro`) so it plays from the first paint; never blocks clicks; skipped with reduced motion. The login sets a 30-second `kmt_intro` cookie only when going to "/"; The overlay sits hidden in Home's static shell and an inline script shows it before the first paint when the cookie is set, then drops the cookie (2026-12-04: reading the cookie on the server streamed the overlay in late, so Home flashed before the intro).

## ADR-040: First hosting on the office network (2026-12-01)
Until the online plan (ADR-025) has its accounts, the dashboard is hosted from this office PC for the office network: `next start` on port 3000 kept alive by pm2 (starts with Windows), opened as http://<pc-ip>:3000. There is no HTTPS on the network, so `ALLOW_HTTP_LOGIN=1` (in .env.local) drops the session cookie's Secure flag; the session then travels unencrypted inside the office network. Never set it on an internet-facing host. Port 3000 needs a Windows firewall rule (administrator) and the PC a fixed IP (router DHCP reservation). After a code change: `npm run build`, then `pm2 restart kmt-dashboard`.

## ADR-041: Office network is the hosting, not just a first step (user, 2026-12-01)
The user updates data only from this PC (the dashboard folders + Update dashboard) or with the admin ID on the Update data page; nothing else. So the dashboard stays on the office network (ADR-040) and the online plan (ADR-025: Vercel, Supabase, sync program) is set aside. TASK-501, 600, 402 and 603-605 are not needed unless the user later wants access from outside the office.

## ADR-042: Office link by computer name; admin changes checked against the Host used (2026-12-01)
The office opens the dashboard as http://MAINTENANCE1:3000 (this PC's name), so no fixed IP or router change is needed; http://<pc-ip>:3000 also works. Found while testing this: the same-site check on Upload / Update dashboard compared the browser's Origin with the server's own address (localhost), so admins on other PCs were refused (403). `sameOrigin` now compares the Origin with the Host the browser used (tests/unit/same-origin.test.ts); other websites are still refused (security.cjs).

## ADR-043: Read-only copy on Vercel, published from the office PC (user, 2026-12-02)
The user wants the dashboard on Vercel and will keep updating data on this PC. So the Vercel site is a read-only snapshot: data/ (imported JSON, accounts, update history) ships with each deploy (`outputFileTracingIncludes` in next.config.ts; `.vercelignore` sends data/ but no secrets, Excel or tests). On Vercel (`VERCEL` env set) the Update data API refuses uploads and imports with a read-only message, and Home hides the Update card (`READ_ONLY` in src/lib/admin.ts). Publishing = update data here as before, then `npm run deploy` (Vercel CLI, `vercel deploy --prod`). data/ is committed to Git (Vercel builds from GitHub) except data/users.json and data/update-history.json; AUTH_SECRET and KMT_USERS (the contents of data/users.json) are set in Vercel's environment variables, so password hashes never go to GitHub. Supersedes the "office network only" part of ADR-041; the office PC + pm2 keeps running as the update station. Known limits: login lockout counts live in memory per server copy, so they are weaker on Vercel (TASK-501); company data and password hashes are stored on Vercel; Vercel's free plan is for non-commercial use (ADR-029).

## ADR-045: Update data works on the hosted site too (user, 2026-12-02)
Replaces the read-only part of ADR-043: the Vercel site has the same Update data page as a PC. Workbooks live in a private Vercel Blob store as "<folder>/<file>" (backups "<folder>/_old/…"); the browser uploads straight to Blob (Part Life files are ~70 MB, over Vercel's 4.5 MB request limit) after this site issues a one-time token for a valid name in that dashboard's folder (src/services/cloudUpload.ts). "Update dashboard" starts .github/workflows/update-data.yml with signed 1-hour download links; it runs the same npm import, commits data/ as the repo owner and pushes, and Vercel redeploys. Status and history come from GitHub's run list plus one small Blob per upload (src/services/cloudUpdate.ts). Mode switch: VERCEL_ENV production/preview. Needs on Vercel: the Blob store connected (BLOB_READ_WRITE_TOKEN) and GITHUB_TOKEN (fine-grained, Actions read/write on the repo). Seed once with scripts/blob-seed.ts. Limits: Blob free tier storage/transfer (Part Life ≈ 400 MB per run); run pages are public with the repo.

## ADR-046: The dashboard folders live inside the project (user, 2026-12-02)
The user moved the Excel folders (Part Life, ANCILLARY, Vehicle Hold For Parts, PO DATA, supervisor) and the design reference folders into fleet-dashboard/. The default folder root is now the project folder (`process.cwd()`) in updateService and every import script; DATA_FOLDERS_ROOT still overrides it (GitHub Actions, tests). Workbooks stay out of Git (*.xlsx ignored); .vercelignore keeps these folders, videos and PDFs out of deploys.

## ADR-047: Pushing Excel rebuilds the data on GitHub (user, 2026-12-04)
The workbooks are in the repo now, and the site reads data/ (built by the imports), not Excel. .github/workflows/import-on-push.yml runs on a push to main that changes files in a dashboard folder: it runs the import of each changed folder (Vehicle Hold also rebuilds PO), commits data/ as the repo owner and pushes, so Vercel redeploys (~2-10 min; Part Life the longest). "Run workflow" in the Actions tab rebuilds all five. Shares the update-data concurrency group with ADR-045's workflow.

## ADR-048: KML back order on the PO Dashboard (user, 2026-12-05)
The PO import now reads the optional KML back-order export in PO DATA (any workbook there whose header has "Part No" and "Pending Qty", whatever its name: it has come as "KMT BACK ORDER <date>" and "KM BO <date>"; OTC Sales Back Order: Order Number, Order Date, Order Item Status, Part No, Part Desc, Pending Qty). Lines with a pending qty (not cancelled/closed) join a part by part number, else by name, and fill the KML fields the page already had: KML pending qty, since the oldest order date, and that order number. The net order qty subtracts KML pending as well as KMT (PO Register). One back-order file at a time (keep only the latest). parseBackOrder / buildPoData in src/features/po/parse.ts, tested.

## ADR-049: Sign in as guest; Supervisor Performance and Update data are admin-only (user, 2026-12-05)
The login card has "Sign in as guest": a 12-hour session for a built-in viewer `guest` (src/lib/auth.ts GUEST, not in users.json, empty hash so no password can match; /api/auth/guest). The guest is never an admin (currentAdmin refuses the name even if an account called "guest" existed). Admin-only: Update data (as before) and now Supervisor Performance: /api/supervisor answers 403 to non-admins, the proxy sends the guest away from /supervisor and /legacy/supervisor*, and Home leaves out every supervisor block for non-admins (stack card, KPI, insights, freshness chip; "Four dashboards"). A non-HttpOnly `kmt_guest=1` cookie only tells the top bar to hide the Supervisor link; the server checks every request itself. Log out and a normal sign-in clear it.

## ADR-050: KMT pending only from 1 Nov 2026; PO Register now covers six months (user, 2026-12-05)
The PO Register export now spans six months ("PO_Register [4618] last six month.xlsx"), so its open lines include old orders. KMT pending ("on order", Pending with suppliers, net order qty) counts only lines dated from KMT_PENDING_FROM = 2026-11-01 (src/features/po/parse.ts; change it there). Vendor lead time keeps using every received line of the register (now ~5,800 lines, 55 vendors).

## ADR-051: Other vendors of the last 6 months on the PO order list (user, 2026-12-11)
The order list's vendor is the last real supplier (KMT Non Bill receipts are not vendors). When a part had supplier inwards (Material MRN, Non Bill excluded) from 2+ vendors in the 183 days up to the ledger's last day, a "×N" pill (N = other vendors) follows the vendor name, like "HELD 2×". Clicking it opens a pop-up: the newest inward from the last vendor, then every inward from the other vendors (make, date, qty, price per unit = ledger Amount / Received Qty). Built in the PO import (po.json `vin`, by part key); the ledger import now keeps each line's Amount.

## ADR-052: Vendor lead time: vendor and part pickers instead of one search box (user, 2026-12-12)
Two pickers built like Part Life's MultiSelect (plain JS in po.html): a button ("Choose vendors" / "Choose parts") opens a search box and a tick list with a hint per item (vendor: its part count; part: its vendor count or vendor) and an item count; several can be ticked. Vendors filter both tables; parts filter the part table and show only the vendors who supplied them. Clicking a vendor row selects just that vendor; "Clear" empties both. Closes on a click outside.

## ADR-053: Vendor lead time by month: the last two full months (user, 2026-12-12)
Besides the 6-month figures, the lead time is averaged per vendor (and overall) for the two full months before the PO Register's end month (now Oct and Nov 2026), counted in the month the goods arrived (last MRN date), so a late-month PO still waiting does not make the newer month look faster. The vendor table gets "<MON> AVG" columns (— when nothing arrived; hover shows the line count) and the overview two cards; the later month carries a solid ▼ (green, faster) or ▲ (red, slower) against the earlier one. The months move with the data. leadTimes(received, to) in src/features/po/parse.ts, tested.

## ADR-054: Vendor lead time analysis (pending, consistency, trend, spend, score, critical lens, download)
- The PO import now keeps, per vendor: lines received, avg, median, fastest, slowest, parts, 90th-percentile days ("90% within"), spend received (Rate × Received Qty), a 6-month series [avg, lines] and open KMT orders [lines, oldest days] (from 1 Nov 2026, as ADR-051). Per part+vendor it adds the average PO rate and the latest make.
- Page: two month pickers compare any two of the six months (▲ red = slower, ▼ green = faster); OPEN ORDERS opens a pop-up of the pending lines (PO no, date, part, qty, days); the 6-month sparkline was dropped (user); a part bought from 2+ vendors shows "Fastest" and, when different, "Cheapest".
- Score (vendors with 3+ lines only): 100 = best; 50% average days, 30% "90% within", 20% oldest open order, each ranked among scored vendors. On-time % and fill rate were left out on purpose (user).
- "Critical & held parts only" rebuilds the vendor figures from parts in the CRITICAL band or that held a vehicle (matched by name).
- The order list shows the fastest vendor under the vendor when it is someone else (data.fast).
- "Download Excel" saves both tables as they are shown, as a CSV Excel opens; hidden for guests.
- Monthly heat map (user): one row per vendor, a cell per month with its average days (green ≤2, ≤4, yellow ≤7, orange ≤14, red over) and the vendor's rank that month (#1 = fastest); overall rank by 6-month average, vendors with under 3 lines not ranked.

## ADR-055: Order list vendor falls back to the PO Register
- Vendor = the ledger's last supplier MRN (ADR-049). When the ledger has none, it is the PO Register's latest receipt for the part (by name), else whom it was last ordered from.
- If neither file has a purchase, the cell says "No purchase since <ledger start>" instead of staying blank. Older vendors need an older Stock Ledger or PO Register in PO DATA.

## ADR-057: Accounts limited to some dashboards
- StoredUser.pages (e.g. ["po"]) limits an account; `npm run user:add -- <name> --only=po,part-life` sets it, `--only=all` lifts it.
- The list is signed into the session token, so the proxy enforces it on pages, legacy files and APIs without reading data/users.json: another dashboard redirects to the first allowed one, its API answers 403. A display cookie kmt_pages trims the top bar.
- Changing the limit needs a new sign-in (user:add re-hashes the password, which ends old sessions).
- First such account: "maintenance", PO only (user, 2026-12-23), with a 7-character password the user chose (below the 8-character minimum of user:add).

## ADR-058: Guest gets an ID and password; passwordless guest closed
- User, 2026-12-23: the guest signs in as "guest" with a password, same access as before (Overview, Part Life, Vehicle Hold, Ancillary, PO; no Supervisor, no Update data). Stored in data/users.json as a viewer limited by pages (ADR-057).
- "Sign in as guest" is gone from the login screen and /api/auth/guest answers 403 (ALLOW_PASSWORDLESS_GUEST=1 reopens it).
- currentUser prefers a stored account over the built-in GUEST of the same name.
- "maintenance" re-created, Part Life only. Both passwords are the user's choice; KMT@123 is under the 8-character minimum.

## ADR-059: Parts demand dashboard from the Demand Analysis folder (2026-12-25)
The user's reference (Demand Analysis/Parts_Demand_Dashboard reference.html) is served as public/legacy/demand.html with its data
from /api/demand. `npm run import:demand` builds data/demand.json from Outward Register [4199] and Vehicle Listing [4206]: only
lines whose Particulars is a listed vehicle count (stock transfers, workshop expenses, party sales drop out); value = Total Amount,
price = value ÷ qty; a model bought in another year is its own row. This reproduces the reference (2,731 vs 2,730 parts, same Rs
11.78 Cr). The reference had Jan–Nov 2026 written in; the page now takes its months from the register period, so the latest month
is the "current" one and the comparison is with the three before it. The Stock Ledger in that folder is not needed. The
workflow imports it when the folder changes. Limited accounts open it only with the "demand" page.

## ADR-060: Part number matching: revision suffix and numbers inside the ledger part name
KML back order and part awaiting lines match a ledger part by exact number, then by name. When both miss: a revision
suffix is dropped (`^(\d{6,})[A-Z]{1,2}\d{0,2}$`, 268081100139J1 → 268081100139) if that base number is in the ledger;
else the number is looked up among 5+ digit tokens written in ledger part names ("CLUTCH PLATE … ( 272425200247 )"),
used only when exactly one part carries it. Replaces the earlier longest-prefix rule. Bands, demand and order formulas unchanged.
