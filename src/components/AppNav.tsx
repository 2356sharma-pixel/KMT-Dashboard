"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { ICONS } from "@/components/icons";
import { useTheme } from "@/components/SectionRail";

/** The KMT horse-and-road emblem from the trailer livery, drawn in the current text colour (works in both themes). */
export function KmtEmblem({ className = "" }: { className?: string }) {
  const mask = "url(/landing/kmt-emblem.png) center / contain no-repeat";
  return <span aria-hidden="true" className={`block aspect-[293/140] bg-current ${className}`} style={{ mask, WebkitMask: mask }} />;
}

// top-bar switcher: jump between dashboards from any page (Overview = the Home figures, past the landing intro)
const LINKS = [
  { href: "/#overview", label: "Overview", icon: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h5v-6h4v6h5V10" /></> },
  { href: "/part-life", label: "Part Life", icon: ICONS.life },
  { href: "/part-awaiting", label: "Vehicle Hold", icon: ICONS.hold },
  { href: "/ancillary", label: "Ancillary", icon: ICONS.anc },
  { href: "/po", label: "PO", icon: ICONS.po },
  { href: "/demand", label: "Demand", icon: ICONS.demand },
  { href: "/supervisor", label: "Supervisor", icon: ICONS.sup },
];
const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[17px] flex-none [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">{children}</svg>
);

const noSubscribe = () => () => {};

export function AppNav() {
  const path = usePathname();
  const router = useRouter();
  useTheme(); // the bar follows the dark/light choice made inside any dashboard (shared key + storage event)
  // guest session (display hint cookie set at guest sign-in): no Supervisor link; the server refuses it anyway (ADR-049)
  const guest = useSyncExternalStore(noSubscribe, () => document.cookie.includes("kmt_guest=1"), () => false);
  // an account limited to some dashboards (display hint cookie "po.part-life"; the proxy enforces it)
  const only = useSyncExternalStore(noSubscribe, () => document.cookie.match(/(?:^|; )kmt_pages=([^;]*)/)?.[1] ?? "", () => "");
  if (path === "/login") return null; // the sign-in screen is full-screen
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 bg-[linear-gradient(90deg,var(--hero2),var(--hero1))] px-3 text-white sm:gap-4 sm:px-5">
      <Link href="/#overview" className="flex flex-none items-center gap-2.5 rounded-xl text-sm font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-white" aria-label="KM Trans Fleet Dashboard, home">
        <KmtEmblem className="w-[34px]" />
        <span className="hidden xl:inline">KM Trans Fleet Dashboard</span>
      </Link>
      <nav aria-label="Dashboards" className="mx-auto min-w-0 overflow-x-auto [scrollbar-width:none]">
        <ul className="flex gap-1 rounded-full bg-white/[0.07] p-1 ring-1 ring-white/10">
          {LINKS.filter((l) => !(guest && l.href === "/supervisor") && (!only || only.split(".").includes(l.href === "/#overview" ? "overview" : l.href.slice(1)))).map((l) => {
            const on = l.href === "/#overview" ? path === "/" : path.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  title={l.label}
                  aria-current={on ? "page" : undefined}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white ${on ? "bg-white text-[#0f1a3a] shadow-sm" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
                >
                  <Icon>{l.icon}</Icon>
                  <span className="hidden md:inline">{l.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <button
        type="button"
        onClick={async () => {
          await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
          router.replace("/login");
          router.refresh(); // drop pages kept from the signed-in session
        }}
        className="inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
      >
        <Icon>
          <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
          <path d="M10 17l-5-5 5-5M5 12h11" />
        </Icon>
        <span className="hidden sm:inline">Log out</span>
      </button>
    </header>
  );
}
