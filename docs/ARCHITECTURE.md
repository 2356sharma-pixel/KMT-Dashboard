# Architecture

Stack follows the Vibe Coding Guide's recommended stack. Reasons are in `DECISIONS.md`.

## Frontend
Next.js (App Router) + TypeScript

## Styling
Tailwind CSS for the app shell and new pages. The existing Supervisor dashboard keeps its own CSS (see ADR-003).

## Backend
Next.js server-side: route handlers for data reads and data uploads.

## Database
Supabase PostgreSQL. Each upload (master sheet, combined report, Jobsheet Register, Vehicle Listing) is parsed and stored as rows, with an `uploads` record (who, when, file name).

## Authentication
Supabase Auth (added at the end, per user's decision). Roles: `admin` (management + vehicle performance team) and `supervisor` (linked to one supervisor name). Enforced server-side and with Postgres row-level security.

## Data update path
```
Excel master sheet on PC  ──►  Sync program (watches folder)  ──►  POST /api/upload (secret key)
                                                                        │
Admin "Upload data" page (any PC/phone, login) ─────────────────────────┤
                                                                        ▼
                                                   Parse + validate ──► Supabase tables
                                                                        │
Browser (PC / phone) ──► Next.js page ──► GET /api/supervisor ──────────┘
```

## Deployment
Vercel (Preview → QA → Production). Domain: `dashboard.kmtrans.in` (DNS record by the domain admin).

## Folder structure
```
fleet-dashboard/
├── docs/                 PRD, ARCHITECTURE, DESIGN, RULES, TEST_PLAN, SECURITY, DECISIONS, MEMORY
├── src/
│   ├── app/              routes: / , /supervisor , /part-life , /api/*
│   ├── components/       shared UI: sidebar, KPI tile, last-updated badge
│   ├── features/
│   │   ├── supervisor/   supervisor page + its data shaping
│   │   └── part-life/
│   ├── services/         Supabase reads/writes only
│   ├── lib/              Supabase client, auth helpers
│   ├── types/
│   └── utils/            Excel parsing (TAT text → minutes, "28.01 %" → 28.01)
├── public/legacy/        the existing Supervisor dashboard HTML
├── sync/                 small Windows sync program (later phase)
├── tests/{unit,e2e}/
├── .env.example
└── README.md
```
Source data folders (`../supervisor`, `../Part Life`) stay **outside** this project and outside Git.

## Architectural rules
- UI components do not contain database logic; database calls live in `src/services/`.
- Excel parsing lives in `src/utils/` and is unit-tested against the real sheets.
- Authorization is checked server-side on every API route, never only in the browser.
- One data path: every page reads from Supabase through `services/`. No page reads Excel directly.
- Adding a dashboard = one folder in `src/features/` + one route + one menu entry.
