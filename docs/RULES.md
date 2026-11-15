# Development Rules

## General
- Use TypeScript.
- Reuse existing components and the existing Supervisor dashboard; do not rebuild what works.
- Do not duplicate logic. Keep functions small.
- Do not modify unrelated files.
- Smallest change that fully solves the task; no features nobody asked for (see PRD "Out of Scope").

## Before Coding
- Read PRD.md, ARCHITECTURE.md, DESIGN.md, this file, TASKS.md and MEMORY.md.
- Inspect the existing implementation.
- Make a plan for large changes and get the user's OK.

## Data
- Every number must trace back to a row in a source Excel file. Never invent figures, targets or benchmarks.
- Parse ERP quirks in one place (`src/utils/`): title rows above the header, `Grand Total :-` rows, `SCRAPED`-style group rows, TAT text (`3 Days 0 : 33`), percent text (`28.01 %`).
- Keep the existing exclusion (Upendra Singh (Gidhani)) and the 3-day TAT target unless the user changes them. Sandeep Kumar (GDNI) is shown (ADR-010).
- Company Excel files never go into Git.

## UI
- Follow DESIGN.md.
- Responsive at 375 / 768 / 1440px.
- Include loading, error and empty states.

## Security
- Never expose API keys; secrets only in `.env.local` and Vercel env vars.
- Validate every upload (type, size, layout) and every request.
- Verify authorization server-side.

## Testing
- Add tests for important functionality (parsers first).
- **Do not run tests after each task** (user, 2026-11-15). Build the features first; run one full testing pass (lint, typecheck, unit, E2E, review) over the whole code later, when the user asks or before deploy.

## Git
- Small commits with descriptive messages (`feat:`, `fix:`, `docs:`).
- One branch per feature once on GitHub.

## Workflow per task
READ → UNDERSTAND → PLAN → IMPLEMENT → COMMIT → UPDATE DOCS (TASKS.md, MEMORY.md, DECISIONS.md). Testing, review and fixes happen in one combined pass later (see Testing).
