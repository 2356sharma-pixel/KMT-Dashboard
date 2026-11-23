"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Dashboards are opened from the cards on Home (user's choice); this bar only leads back there.
export function AppNav() {
  const path = usePathname();
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-card px-4 sm:px-5">
      <Link href="/" className="flex items-center gap-2.5 rounded-xl text-sm font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-accent" aria-label="KM Trans Fleet Dashboard, home">
        <span className="grid size-8 place-items-center rounded-xl bg-accent text-ink-text" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="size-[18px] [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">
            <path d="M3 16V8h11v8M14 11h4l3 3v2h-7" />
            <circle cx="7" cy="17" r="2" />
            <circle cx="17" cy="17" r="2" />
          </svg>
        </span>
        KM Trans Fleet Dashboard
      </Link>
      {path !== "/" && (
        <Link
          href="/"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-card2 px-3.5 py-2 text-sm font-medium hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">
            <path d="M3 11l9-7 9 7" />
            <path d="M5 10v10h5v-6h4v6h5V10" />
          </svg>
          Home
        </Link>
      )}
    </header>
  );
}
