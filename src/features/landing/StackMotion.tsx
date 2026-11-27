"use client";

import { useEffect, useRef } from "react";

/**
 * Smooth "deck" feel for the sticky dashboard cards: as each later card slides over a card, that card shrinks a
 * little and dims, so the stack reads as cards going into a pile rather than stopping dead. Scroll-linked, so it is
 * exactly as fast as the user's scrolling; nothing moves with reduced motion.
 */
export function StackMotion({ className, step, children }: { className?: string; step: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scroller = box.current!.closest<HTMLElement>("[data-scroll]")!;
    const cards = [...box.current!.querySelectorAll<HTMLElement>(":scope > article")];
    let raf = 0;
    const update = () => {
      raf = 0;
      const tops = cards.map((c) => c.getBoundingClientRect().top); // transform-origin is the top, so scaling keeps it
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

  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
