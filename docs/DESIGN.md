# Design System

Taken from the existing `SUPERVISOR PERFORMANCE DASHBOARD.html`, so new pages match it. Do not invent a second style.

## Style
Calm, data-first operations dashboard. Soft neutral background, white cards, one muted green accent. Light and dark themes.

## Typography
`"Inter", "Geist", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`

## Colors
| Token | Light | Dark |
|---|---|---|
| `--bg` background | `#e9e9e1` | `#080808` |
| `--card` card | `#ffffff` | `#141414` |
| `--card2` inset card | `#f4f4ee` | `#1e1e1e` |
| `--fg` text | `#141614` | `#f3f3f3` |
| `--muted` | `#676a63` | `#8e8e8e` |
| `--dim` | `#676a64` | `#858585` |
| `--accent` | `#5f806b` | `#b9e17f` |
| `--accent-text` | `#4a6b57` | `#b9e17f` |
| `--ok` good | `#36754d` | `#b9e17f` |
| `--warn` | `#8f5f07` | `#f2c96b` |
| `--bad` | `#b34532` | `#f29a86` |
| `--line` borders | `rgba(20,22,20,.07)` | `rgba(255,255,255,.09)` |

Chart series (light): `#4f7a5f #3f6fa8 #d9993a #c9604d #7a67b8 #2f9a93 #c4528a #6b7468 #9aa03a #a9683f`
Chart series (dark): `#b9e17f #f3e7c9 #8fd3e8 #f29a86 #c7b3f0 #7fe3c5 #f2c96b #f0a9cb #6fc7c2 #f5b98a`
Target line: `#8f5f07` light / `#f2c96b` dark.

All text colours meet WCAG AA 4.5:1 on card, inset and page backgrounds in both themes (TASK-209, 2026-11-16). Light `--dim` now equals `--muted`; small grey text cannot be fainter and stay readable.

## Design-check exceptions
Impeccable flags Inter as an "overused font" and the `#e9e9e1` background as a "cream palette". Both are this dashboard's existing identity (ADR-003), so they are recorded as ignores in `.impeccable/config.json`.

## Shape
- Cards and panels: radius `24px` (`--r`); smaller inner elements 10–18px.
- Pills, badges, chips: `999px`.
- Shadow light: `0 1px 2px rgba(20,25,20,.04), 0 12px 32px rgba(20,25,20,.06)`.

## Components
- Side rail with icon buttons and a theme switch (existing).
- KPI tiles row, panels with an `h2` title, filter chips for supervisors and period.
- Buttons: primary (accent), secondary (outline), destructive (`--bad`, only for upload delete).

## UX Requirements
- Mobile responsive: test at 375px, 768px, 1440px. Side menu becomes ☰ on phone; tables scroll inside their panel, never the whole page.
- Loading states while data loads.
- Empty states (e.g. a supervisor with no jobs in a month).
- Error states (data failed to load, bad upload file) in plain words.
- "Data last updated: <date, time>" visible on every page.
- Light/dark theme follows the existing switch.
- Keyboard-reachable controls, visible focus, labels on every input.
