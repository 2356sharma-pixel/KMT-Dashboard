# KM Trans Fleet Dashboard

Web dashboard for K M Trans Logistics: workshop supervisor performance and spare-part life, viewable on PC and mobile.

**Status:** planning complete, app not built yet. See `TASKS.md` and `docs/MEMORY.md`.

## Docs
| File | Purpose |
|---|---|
| `docs/PRD.md` | What we build and why |
| `docs/ARCHITECTURE.md` | How it is built |
| `docs/DESIGN.md` | How it looks |
| `docs/RULES.md` | How code is written |
| `TASKS.md` | What to build next |
| `docs/DECISIONS.md` | Why we chose what we chose |
| `docs/MEMORY.md` | Current state |
| `docs/TEST_PLAN.md` | How we check it works |
| `docs/SECURITY.md` | How we protect it |
| `PRODUCT.md` | Product and data facts (used by Impeccable) |

## Data
Source Excel files live **outside** this folder in `../supervisor` and `../Part Life`, and are never committed.

## Run locally
Not available yet (TASK-101). Will be:
```
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3000
```
