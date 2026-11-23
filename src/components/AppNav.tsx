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

function Links() {
  const path = usePathname();
  return (
    <ul className="flex flex-col gap-1">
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
              className="block rounded-xl px-3 py-2 text-sm font-medium hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-text"
            >
              {p.label}
            </Link>
          </li>
        ),
      )}
    </ul>
  );
}

const Brand = () => <span className="text-sm font-semibold tracking-tight">KM Trans Fleet Dashboard</span>;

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

      {/* Desktop: fixed side menu */}
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r border-line bg-card p-4 lg:flex">
        <Brand />
        <nav aria-label="Dashboards">
          <Links />
        </nav>
      </aside>
    </>
  );
}
