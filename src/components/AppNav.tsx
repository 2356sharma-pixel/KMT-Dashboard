"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "@/components/SectionRail";

// Dashboards are opened from the cards on Home (user's choice); this bar only leads back there.
export function AppNav() {
  const path = usePathname();
  const router = useRouter();
  useTheme(); // the bar follows the dark/light choice made inside any dashboard (shared key + storage event)
  if (path === "/login") return null; // the sign-in screen is full-screen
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
        <span className="hidden sm:inline">KM Trans Fleet Dashboard</span>
      </Link>
      <div className="flex items-center gap-2">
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
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
            router.replace("/login");
            router.refresh(); // drop pages kept from the signed-in session
          }}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium text-muted hover:bg-accent-soft hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
            <path d="M10 17l-5-5 5-5M5 12h11" />
          </svg>
          Log out
        </button>
      </div>
    </header>
  );
}
