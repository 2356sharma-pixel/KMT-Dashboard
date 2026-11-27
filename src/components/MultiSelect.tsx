"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";


/** An option: its value, plus an optional hint shown under it and searched too (e.g. a part's number). */
export type Option = string | { value: string; hint?: string };
const valueOf = (o: Option) => (typeof o === "string" ? o : o.value);
const hintOf = (o: Option) => (typeof o === "string" ? "" : (o.hint ?? ""));

/**
 * Dropdown with search and checkboxes. Nothing selected = "All".
 * Search matches the value or its hint; every typed word must appear, in any order ("clutch 380").
 * Values starting with the search come first.
 */
export function MultiSelect({
  label,
  options,
  selected,
  onChange,
  allText = "All",
  placeholder,
  numbersMatchValueOnly = false,
}: {
  label: string;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
  allText?: string;
  placeholder?: string;
  /** a typed word without letters (a number) matches only the value, not the hint */
  numbersMatchValueOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  // Deselecting anything (untick, ×, Clear, or "Clear all" outside) empties the search box.
  const [prevSelected, setPrevSelected] = useState(selected);
  if (prevSelected !== selected) {
    setPrevSelected(selected);
    if (selected.length < prevSelected.length) setQ("");
  }

  const chosen = useMemo(() => new Set(selected), [selected]);
  // Order never changes while ticking, so the list stays where the user is; picks show as tags above it.
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    const words = s.split(/\s+/);
    const hit = options.filter((o) => {
      const value = valueOf(o).toLowerCase();
      const text = `${value} ${hintOf(o)}`.toLowerCase();
      return words.every((w) => (numbersMatchValueOnly && !/[a-z]/.test(w) ? value : text).includes(w));
    });
    const starts = (o: Option) => (valueOf(o).toLowerCase().startsWith(s) ? 0 : 1);
    return hit.sort((a, b) => starts(a) - starts(b)); // stable: otherwise keeps the given order
  }, [options, q, numbersMatchValueOnly]);

  const toggle = (o: string) => onChange(chosen.has(o) ? selected.filter((x) => x !== o) : [...selected, o]);
  const summary = selected.length === 0 ? allText : selected.length === 1 ? selected[0] : `${selected.length} selected`;

  return (
    <div ref={box} className="relative text-xs text-muted">
      <span id={`${id}-l`}>{label}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-l ${id}-v`}
        onClick={() => setOpen((o) => !o)}
        className="mt-1 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-card2 px-3 text-left text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span id={`${id}-v`} className="truncate">{summary}</span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-1 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line bg-card p-2 shadow-[0_12px_32px_rgba(13,27,62,.18)]">
          <div className="flex items-center gap-2">
            <input
              autoFocus
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={placeholder ?? `Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              className="min-h-11 w-full rounded-xl border border-line bg-card2 px-3 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent"
            />
            {selected.length > 0 && (
              <button type="button" onClick={() => onChange([])} className="min-h-11 shrink-0 rounded-xl px-3 text-sm text-accent-text hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent">
                Clear
              </button>
            )}
          </div>
          <ul role="listbox" aria-multiselectable="true" aria-label={label} className="mt-2 max-h-72 overflow-y-auto">
            {matches.map((o) => {
              const v = valueOf(o);
              const hint = hintOf(o);
              return (
                <li key={v} role="option" aria-selected={chosen.has(v)}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-fg hover:bg-card2">
                    <input type="checkbox" checked={chosen.has(v)} onChange={() => toggle(v)} className="size-4 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0">
                      <span className="block break-all">{v || "(blank)"}</span>
                      {hint && <span className="block break-all text-xs text-muted">{hint}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {matches.length === 0 && <p className="px-2 py-3 text-sm">Nothing matches “{q}”.</p>}
          {matches.length > 0 && <p className="px-2 pt-2">{matches.length.toLocaleString("en-IN")} {matches.length === 1 ? "item" : "items"}</p>}
          {selected.length > 0 && (
            <ul aria-label={`Selected ${label.toLowerCase()}`} className="mt-2 flex max-h-24 flex-wrap gap-1 overflow-y-auto border-t border-line pt-2">
              {selected.map((o) => (
                <li key={o}>
                  <button
                    type="button"
                    onClick={() => toggle(o)}
                    aria-label={`Remove ${o}`}
                    className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full bg-accent-soft px-2.5 text-xs text-accent-text hover:bg-card2 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span className="truncate">{o}</span>
                    <span aria-hidden>×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
