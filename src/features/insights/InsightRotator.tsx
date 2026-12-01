"use client";

import { useEffect, useRef, useState } from "react";

const EVERY_MS = 3000; // user asked for faster turns (was 5 s)

/**
 * Shows one insight at a time and moves to the next every 3 s (user's choice). It stops while the pointer or keyboard
 * focus is on the card, when the pause button is pressed, and never starts for people who ask for less motion.
 * Every panel stays in the page, stacked in one grid cell, so the card keeps the height of the tallest.
 */
export function InsightRotator({ titles, panels }: { titles: string[]; panels: React.ReactNode[] }) {
  const [on, setOn] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(false); // pointer or focus inside
  const [still, setStill] = useState(false); // prefers-reduced-motion
  const [away, setAway] = useState(false); // card off screen or tab hidden: no point turning pages nobody sees
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let off = false, hidden = document.hidden;
    const sync = () => setAway(off || hidden);
    const io = new IntersectionObserver(([e]) => ((off = !e.isIntersecting), sync()));
    io.observe(box.current!);
    const vis = () => ((hidden = document.hidden), sync());
    document.addEventListener("visibilitychange", vis);
    return () => (io.disconnect(), document.removeEventListener("visibilitychange", vis));
  }, []);

  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(m.matches);
    const t = setTimeout(sync, 0);
    m.addEventListener("change", sync);
    return () => (clearTimeout(t), m.removeEventListener("change", sync));
  }, []);

  const running = !paused && !hold && !still && !away;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setOn((i) => (i + 1) % panels.length), EVERY_MS);
    return () => clearInterval(t);
  }, [running, panels.length]);

  return (
    <div
      ref={box}
      className="flex min-w-0 flex-1 flex-col gap-3"
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHold(false)}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-medium text-muted">Insights</h2>
        <div className="flex items-center gap-1">
          {titles.map((t, i) => (
            <button
              key={t}
              type="button"
              aria-label={t}
              aria-current={on === i ? "true" : undefined}
              onClick={() => setOn(i)}
              className="grid size-6 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className={`block size-2 rounded-full ${on === i ? "bg-accent" : "bg-line"}`} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play the insights" : "Pause the insights"}
            title={paused ? "Play" : "Pause"}
            className="ml-1 grid size-7 place-items-center rounded-full border border-line text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
          >
            <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
              {paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
            </svg>
          </button>
        </div>
      </div>
      {/* announce only when the user changes it, not every 5 s */}
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]" aria-live={running ? "off" : "polite"}>
        {panels.map((p, i) => (
          <div key={titles[i]} className={`flex min-w-0 flex-col gap-1.5 transition-[opacity,visibility] duration-300 ease-out [grid-area:1/1] motion-reduce:transition-none ${on === i ? "visible opacity-100" : "invisible opacity-0"}`} aria-hidden={on !== i}>
            {p}
          </div>
        ))}
      </div>
    </div>
  );
}
