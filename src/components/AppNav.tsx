"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// One entry per dashboard; a later dashboard is one more line here.
const PAGES: Array<{ href: string; label: string; soon?: boolean }> = [
  { href: "/", label: "Home" },
  { href: "/part-life", label: "Part Life" },
  { href: "/ancillary", label: "Ancillary Vendors" },
  { href: "/part-awaiting", label: "Vehicle Hold for Parts" },
  { href: "/po", label: "PO Dashboard" },
  { href: "/supervisor", label: "Supervisor Performance" },
];

function Links({ row }: { row?: boolean }) {
  const path = usePathname();
  return (
    <ul className={row ? "flex items-center gap-1" : "flex flex-col gap-1"}>
      {PAGES.map((p) =>
        p.soon ? (
          <li key={p.href} className="rounded-xl px-3 py-2 text-sm text-muted">
            {p.label} <span className="text-xs">(coming soon)</span>
          </li>
        ) : (
          <li key={p.href}>
            <Link
              href={p.href}
              aria-current={path === p.href ? "page" : undefined}
              className={`block ${row ? "whitespace-nowrap rounded-full px-3.5" : "rounded-xl px-3"} py-2 text-sm font-medium hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-text`}
            >
              {p.label}
            </Link>
          </li>
        ),
      )}
    </ul>
  );
}

const Brand = () => (
  <span className="flex flex-none items-center gap-2.5 text-sm font-semibold tracking-tight">
    <span className="grid size-8 place-items-center rounded-xl bg-accent text-ink-text" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-[18px] [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">
        <path d="M3 16V8h11v8M14 11h4l3 3v2h-7" />
        <circle cx="7" cy="17" r="2" />
        <circle cx="17" cy="17" r="2" />
      </svg>
    </span>
    KM Trans Fleet Dashboard
  </span>
);

export function AppNav() {
  return (
    <>
      {/* Phone and tablet: top bar with a ☰ menu */}
      <details className="group border-b border-line bg-card lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 [&::-webkit-details-marker]:hidden">
          <Brand />
          <span aria-hidden className="text-xl leading-none">☰</span>
          <span className="sr-only">Open menu</span>
        </summary>
        <nav aria-label="Dashboards" className="px-2 pb-3">
          <Links />
        </nav>
      </details>

      {/* Desktop: top bar with a tab per dashboard */}
      <header className="hidden h-14 shrink-0 items-center gap-6 border-b border-line bg-card px-5 lg:flex">
        <Brand />
        <nav aria-label="Dashboards" className="min-w-0 overflow-x-auto">
          <Links row />
        </nav>
      </header>
    </>
  );
}
