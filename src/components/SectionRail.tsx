"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// Same key as the Supervisor page, so a theme chosen on one page applies to the other.
const THEME_KEY = "supDashTheme";
type Theme = "light" | "dark";

const changed = new Set<() => void>();
let picked: Theme | null = null; // used when the browser blocks storage (some private windows)
function savedTheme(): Theme {
  let saved: string | null = picked;
  try {
    saved = localStorage.getItem(THEME_KEY) ?? picked;
  } catch {}
  return saved === "dark" || saved === "light" ? saved : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function subscribe(cb: () => void) {
  changed.add(cb);
  addEventListener("storage", cb); // a theme picked in another tab
  return () => (changed.delete(cb), removeEventListener("storage", cb));
}

/** Light/dark theme, remembered in the browser; follows the system setting until the user picks one. Null while rendering on the server. */
export function useTheme() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, savedTheme, () => null);
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    picked = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, picked);
    } catch {}
    changed.forEach((cb) => cb());
  };
  return { theme, toggle };
}

const Svg = ({ children, className = "size-[19px]" }: { children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} [fill:none] [stroke:currentColor] [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]`}>
    {children}
  </svg>
);

export const MoonIcon = () => <Svg className="size-[17px]"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></Svg>;
export const SunIcon = () => <Svg className="size-[17px]"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>;

export interface RailItem {
  id: string;
  label: string;
  /** SVG paths drawn in a 24×24 box */
  icon: React.ReactNode;
}

/** The Supervisor page's left rail: logo, round section buttons (label on hover), theme button. A row on phones. */
export function SectionRail({ items, theme, onToggleTheme }: { items: RailItem[]; theme: "light" | "dark" | null; onToggleTheme: () => void }) {
  const [active, setActive] = useState(items[0]?.id);

  // highlight the section nearest the top of the view
  const ids = items.map((i) => i.id).join(",");
  useEffect(() => {
    const els = ids.split(",").map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: "0px 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [ids]);

  const go = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    // nav bar at the top (user's choice), stays in view while scrolling
    <aside className="sticky top-0 z-30 flex items-center gap-3.5 overflow-x-auto bg-bg pb-1.5 pt-2.5 sm:pt-3.5">
      <div className="grid size-12 flex-none place-items-center text-accent" aria-hidden="true">
        <Svg className="size-[34px] [stroke-width:2.2]">
          <path d="M12 2v6M12 16v6M2 12h6M16 12h6M4.9 4.9l4.2 4.2M14.9 14.9l4.2 4.2M19.1 4.9l-4.2 4.2M9.1 14.9l-4.2 4.2" />
        </Svg>
      </div>
      <nav aria-label="Sections" className="flex flex-none gap-2 rounded-[36px] border border-line bg-card px-2.5 py-2 shadow-[var(--shadow)]">
        {items.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => go(i.id)}
            aria-label={i.label}
            title={i.label}
            aria-current={active === i.id ? "true" : undefined}
            className={`flex h-11 min-w-11 items-center justify-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-accent ${active === i.id ? "bg-ink pl-[13px] pr-4 text-ink-text" : "text-muted hover:bg-card2 hover:text-fg"}`}
          >
            <Svg>{i.icon}</Svg>
            {active === i.id && <span className="whitespace-nowrap text-[12.5px] font-medium">{i.label}</span>}
          </button>
        ))}
      </nav>
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Switch between light and dark mode"
        title="Switch light / dark mode"
        className="ml-auto grid size-[46px] flex-none place-items-center rounded-full border border-line bg-card text-fg shadow-[var(--shadow)] hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent"
      >
        {theme === "dark" ? <SunIcon /> : <MoonIcon />}
      </button>
    </aside>
  );
}
