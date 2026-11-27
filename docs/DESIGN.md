# Design System

Layout taken from the existing `SUPERVISOR PERFORMANCE DASHBOARD.html`, so new pages match it. Colours follow the K M Trans website: white and the trailer's container navy (ADR-031). Do not invent a second style.

## Style
Calm, data-first operations dashboard. Cool light background, white cards, container-navy accent with a brighter blue for links and highlights. Light and dark themes; dark is calm charcoal-navy with the same solid navy banner as light, never bright light-blue slabs (user, 2026-11-26: the light-blue dark mode looked "AI generated and funky").

## Typography
`"Inter", "Geist", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`

## Colors
| Token | Light | Dark |
|---|---|---|
| `--bg` background | `#eef2f8` | `#0c1018` |
| `--card` card | `#ffffff` | `#141a25` |
| `--card2` inset card | `#f2f5fb` | `#1b2331` |
| `--fg` text | `#0d1b3e` | `#f3f3f3` |
| `--muted` | `#56627f` | `#a4acbd` |
| `--dim` | `#56627f` | `#a4acbd` |
| `--accent` (container navy) | `#1b2a5e` | `#9fb6e3` |
| `--accent-text` | `#2450c8` | `#9fb6e3` |
| `--ok` good | `#36754d` | `#7fd6a0` |
| `--warn` | `#8f5f07` | `#f2c96b` |
| `--bad` | `#b34532` | `#f29a86` |
| `--line` borders | `rgba(13,27,62,.07)` | `rgba(255,255,255,.09)` |
| `--hero1` → `--hero2` (banner, highlighted card) | `#22356f` → `#0a1430` (white text) | `#22356f` → `#121d40` (white text, as in light) |

Chart series (light): `#2450c8 #3f6fa8 #d9993a #c9604d #7a67b8 #2f9a93 #c4528a #6b7468 #9aa03a #a9683f`
Chart series (dark): `#9fb6e3 #f3e7c9 #8fd3e8 #f29a86 #c7b3f0 #7fe3c5 #f2c96b #f0a9cb #6fc7c2 #f5b98a`
Login screen: navy radial background `#16224a → #0a1430 → #060b1c`, light-blue rings `#8fb0ff`, Login button `#a9c3ff → #6f93f5`.
Target line: `#8f5f07` light / `#f2c96b` dark.

Text colours are chosen for WCAG AA 4.5:1 on card, inset and page backgrounds in both themes (first checked TASK-209, 2026-11-16; navy palette not yet re-run through the full contrast check). Light `--dim` equals `--muted`; small grey text cannot be fainter and stay readable.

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
