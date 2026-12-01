"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Smooth "deck" feel for the sticky dashboard cards: as each later card slides over a card, that card shrinks a
 * little and dims, so the stack reads as cards going into a pile rather than stopping dead. Scroll-linked, so it is
 * exactly as fast as the user's scrolling; nothing moves with reduced motion.
 * Also draws a side rail (wide screens) showing which card is on top; clicking an entry scrolls to that card.
 */
export function StackMotion({ className, step, labels, children }: { className?: string; step: number; labels: string[]; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scroller = box.current!.closest<HTMLElement>("[data-scroll]")!;
    const cards = [...box.current!.querySelectorAll<HTMLElement>(":scope > article")];
    let raf = 0;
    const update = () => {
      raf = 0;
      const tops = cards.map((c) => c.getBoundingClientRect().top); // transform-origin is the top, so scaling keeps it
      // the card on top = the last one that has reached the upper half of the view
      const mid = scroller.getBoundingClientRect().top + scroller.clientHeight / 2;
      setActive(Math.max(0, tops.filter((t) => t < mid).length - 1));
      if (still) return;
      cards.forEach((c, i) => {
        // how far each later card has slid over this one (0 = not yet, 1 = settled on top), added up
        let depth = 0;
        for (let j = i + 1; j < cards.length; j++) {
          depth += Math.min(1, Math.max(0, 1 - (tops[j] - tops[i] - step * (j - i)) / c.offsetHeight));
        }
        c.style.transform = `scale(${1 - 0.04 * depth})`;
        c.style.filter = depth ? `brightness(${1 - 0.1 * Math.min(depth, 2)})` : "";
      });
    };
    const onScroll = () => (raf ||= requestAnimationFrame(update));
    scroller.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [step]);

  // sticky cards report their stuck position, so add up the heights before card i to find where it settles
  const jump = (i: number) => {
    const scroller = box.current!.closest<HTMLElement>("[data-scroll]")!;
    const cards = [...box.current!.querySelectorAll<HTMLElement>(":scope > article")];
    const boxTop = box.current!.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const before = cards.slice(0, i).reduce((s, c) => s + c.offsetHeight + parseFloat(getComputedStyle(c).marginBottom), 0);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({ top: boxTop + before - parseFloat(getComputedStyle(cards[i]).top) + 1, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div ref={box} className={`relative ${className ?? ""}`}>
      <nav aria-label="Jump to a dashboard" className="absolute inset-y-0 right-full mr-8 hidden w-36 xl:block">
        <ol className="sticky top-[12cqh] flex flex-col gap-1 border-l border-white/15">
          {labels.map((l, i) => (
            <li key={l}>
              <button
                type="button"
                onClick={() => jump(i)}
                aria-current={i === active ? "step" : undefined}
                className={`-ml-px flex w-full items-baseline gap-2 border-l-2 py-1.5 pl-3 text-left text-[12px] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#8fb0ff] ${i === active ? "border-[#8fb0ff] font-semibold text-white" : "border-transparent text-[#aab7d8] hover:text-white"}`}
              >
                <span className="tabular-nums opacity-60">{String(i + 1).padStart(2, "0")}</span>
                {l}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {children}
    </div>
  );
}
