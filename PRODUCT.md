# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Hosted web app (user's choice, 2026-10-27). **Requirement (2026-11-05):** everyone must reach it over the internet from both PC and mobile phone, so it is hosted online (not office-only) and every page must work at phone width. **Stack (2026-11-15, per the user's Vibe Coding Guide):** Next.js + TypeScript + Tailwind, Supabase (database + auth), Vercel hosting, Playwright tests. Details in `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`.

## Users

One dashboard for three audiences at K M Trans Logistics Private Limited:
- **Management:** reviews workshop and fleet maintenance performance across supervisors and branches.
- **Vehicle performance team:** analyses the data and spots problems.
- **Workshop supervisors:** check their own performance.

## Product Purpose

First priority: **workshop supervisor performance**, i.e. comparing supervisors month by month on vehicles handled, TAT, cost per jobsheet, delayed jobs and breakdowns.

The site is one web app with a side menu and one page per dashboard. Confirmed dashboards (2026-10-27):
1. **Supervisor Performance** (built first)
2. **Part Life**: KM per clutch plate, pressure plate and flywheel, by vehicle, model and supplier.

The user will add more dashboards later (e.g. workshop load, cost tracking), so adding a page must stay easy.

## Operating Context

- Source data is `.xlsx` exports from the company's fleet ERP (report IDs in sheet names, e.g. `rpt_BUS_FRP_91248_WorkShopSuper`). There is no ERP API.
- **Monthly update path (2026-11-05, Google Sheets dropped):** the team keeps updating the master Excel files in the PC folder (`../supervisor`). A sync program on that PC sends changed files to the app, with an admin upload page as backup (confirmed 2026-11-15). The vehicle model/year section is kept, so the Jobsheet Register and Vehicle Listing are uploaded too. The dashboard stays online when the PC is off.
- `master sheet.xlsx` holds one tab, "MONTH WISE MASTER FILE": month blocks (`JAN MONTH`, `FEB MONTH`, … `OCT MONTH` as of 2026-11-15) stacked vertically, each with the 11-column header and a `Grand Total :-` row. `COMBINED REPORT 1 JAN TO 31 OCT.xlsx` holds the period totals; its file name changes as months are added.
- Existing dashboard: `supervisor/SUPERVISOR PERFORMANCE DASHBOARD.html` (self-contained, data embedded as `DATA`; 3-day TAT target; excludes Upendra Singh (Gidhani); Sandeep Kumar (GDNI) shown per ADR-010). It becomes the Supervisor Performance page.

## Capabilities and Constraints

- **Access control:** supervisors see only their own figures; management and the vehicle performance team see everything. A login is therefore required, mapping each user to a supervisor or an all-access role. **Deferred:** the user will set up login at the end of the build (2026-10-27). Until then the app shows all data, so it must not be shared with supervisors.
- **Workshop Supervisor Performance [91248]** columns: Supervisor, No of Vehicles, Avg Veh/Day, Avg TAT (certification complete → job activation), Avg Cost per Jobsheet, ORM Pending, Red Jobs, Jobs >3 Days (count and %), Vehicle Breakdown. TAT is text like `3 Days 0 : 33`; percentages are text like `28.01 %`. Supervisor names carry a branch in brackets, e.g. `Anshuman Singh (GDNI)`; one row is the pseudo-supervisor `Enroute Supervisor`.
- **Vehiclewise Spare Detail [91158]** (`Part Life/*.xlsx`, one file per part type/size): Branch, Bill Date, Bill No, Vehicle, Vehicle Model, Driver Code, Driver Name, Trailor, Job, Nature, Supervisor Name, Job group, Spare, KM Reading, Store / Supplier, Qty. 2021–2026.
- **Jobsheet Register [4186]**: Office Name, Job Sheet No, In Date, JS Type Name, Vehicle No, Driver Name, Owner Name, Supervisor Name, Km Reading, Additional Km Run, Km Run, Out Date, Exp Date, Completion Date, Narration, Pending Remark. ~16.6k rows, 2026.
- **Vehicle Listing [4206]**: ~4.7k rows.
- ERP exports have 4–5 title/filter rows above the header, and group-label rows (e.g. `SCRAPED`) mixed in with records.

## Brand Commitments

Company name: K M Trans Logistics Private Limited. No logo or brand guidelines provided.

## Evidence on Hand

Real operational data only (paths above). There are no performance targets, benchmarks or thresholds, so the dashboard must not invent any.

## Product Principles

- Every number traces back to a row in a source export.
- Supervisors are compared fairly: same period, same definitions.
- A supervisor never sees another supervisor's figures.
- The monthly refresh is a paste into the Google Sheet, nothing more.
