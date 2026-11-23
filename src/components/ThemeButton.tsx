"use client";

import { MoonIcon, SunIcon, useTheme } from "@/components/SectionRail";

/** The light/dark badge button used in page headers; shares the theme with every dashboard. */
export function ThemeButton({ className }: { className: string }) {
  const { theme, toggle } = useTheme();
  return (
    <button type="button" onClick={toggle} aria-label="Switch between light and dark mode" className={`${className} cursor-pointer hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent`}>
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}
