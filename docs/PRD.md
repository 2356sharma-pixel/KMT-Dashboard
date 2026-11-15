# Product Requirements Document

## Product
KM Trans Fleet Dashboard

## Problem
K M Trans Logistics tracks workshop and spare-part performance in Excel exports from its fleet ERP. The numbers live in separate files on one PC, so management, the vehicle performance team and workshop supervisors cannot check them from their own PC or phone, and comparing supervisors month by month takes manual work.

## Target Users
- **Management:** reviews workshop performance across supervisors and branches.
- **Vehicle performance team:** analyses the data, spots problems, updates the data each month.
- **Workshop supervisors:** check their own performance only.

## Goal
One web dashboard, reachable over the internet from PC and mobile, with a separate page per dashboard, fed from the master Excel files the team already maintains.

## Core Features
1. Supervisor Performance dashboard
2. Part Life dashboard
3. Monthly data update from the master Excel file
4. Login with roles (supervisor sees own figures; management and team see all)

## MVP
- App shell with side menu (collapses to ☰ on phone)
- Supervisor Performance page: the existing `supervisor/SUPERVISOR PERFORMANCE DASHBOARD.html`, reading live data instead of its embedded copy
- Data loaded from `master sheet.xlsx` (month blocks Jan–Oct 2026), the combined Jan–Oct report, and the Jobsheet Register + Vehicle Listing (for the vehicle model/year section)
- "Data last updated" timestamp on every page
- Works at phone, tablet and desktop widths

Then, in order: Part Life page → data sync from the PC folder → login → deploy.

## Out of Scope (first version)
- Direct ERP connection (there is no ERP API)
- Workshop Load and Cost Tracking dashboards (later pages)
- Editing figures inside the dashboard
- Native mobile app (the website works on phones instead)
- Alerts, emails, exports to PDF
- Performance targets the data does not contain (only the existing 3-day TAT target)

## Success Criteria
A user should be able to:
1. Open the dashboard link on a PC and on a phone.
2. See every supervisor's monthly figures for Jan–Oct 2026, matching `master sheet.xlsx` exactly.
3. See Jan–Oct totals matching the combined report exactly.
4. Filter by supervisor and month.
5. See the new month after the master sheet is updated, without a developer.
6. As a supervisor, see only their own figures (after login is added).
