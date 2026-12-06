"use client";

import { useEffect, useRef } from "react";
import { KmtEmblem } from "@/components/AppNav";

/*
 * First screen after sign-in: "Move the Extraordinary." with a stretched "o" that is a navy window onto the truck video.
 * Scrolling zooms the camera through that "o" (as in the user's reference recording): the video fades in as a glimpse through it, the letters fly
 * outward, the "o" grows until the video fills the screen, then it fades out over the dashboard cards underneath.
 * The video (the user's Flow clip of a KMT Tata truck on a daylight highway, logo already on the trailer) is 95 WebP frames in
 * public/landing/frames, 1280x720 at 12 fps, generator watermarks painted out. No blended frames: blending the loop seam
 * showed the trailer logo twice. Instead the clip starts from its first frame when it appears, so a normal scroll ends
 * before its loop point.
 */
const N = 95, FW = 1280, FH = 720;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Box = { x: number; y: number; w: number; h: number };

export function Landing() {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const intro = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = track.current!.closest<HTMLElement>("[data-scroll]")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The 95 video frames (~5 MB) load once the page is idle (or at the first scroll, if sooner), not with the page.
    // Each is decoded before use: drawing a frame that is still loading or undecoded left the "o" blank or stalled a
    // scroll frame, which showed as the video jittering.
    let frames: HTMLImageElement[] = [];
    const ready: boolean[] = [];
    let shown: HTMLImageElement | null = null; // last frame drawn: kept on screen while the next one is not ready yet
    const loadFrames = () => {
      if (frames.length) return;
      frames = Array.from({ length: N }, (_, i) => {
        const im = new Image();
        im.decoding = "async";
        im.src = `/landing/frames/f${String(i).padStart(3, "0")}.webp?v=road2`; // ?v: the frame names were reused for the new video
        im.decode().then(() => (ready[i] = true), () => {});
        return im;
      });
    };
    const idle = "requestIdleCallback" in window ? requestIdleCallback(loadFrames, { timeout: 2500 }) : setTimeout(loadFrames, 1500);
    let lastTop = -1; // nothing to redraw while the page stands still and no video plays
    const g = canvas.current!.getContext("2d")!;
    let t0 = 0; // when the video appeared in the "o"; 0 = not showing
    let raf = 0, alive = true, sMax = 1;
    const RING = 0.07; // outline width, as a share of the "o" height

    // the zoom scales the headline around the centre of the "o"
    function measure() {
      // the page can be left (or kept hidden by the router) while a resize or frame is queued: its elements are gone then
      if (!zoom.current || !pill.current || !stage.current || !canvas.current) return;
      lastTop = -1; // resizing the canvas below clears it: draw again on the next frame
      zoom.current.style.transform = "none";
      const z = zoom.current!.getBoundingClientRect(), o = pill.current!.getBoundingClientRect();
      const cx = o.left - z.left + o.width / 2, cy = o.top - z.top + o.height / 2;
      zoom.current!.style.transformOrigin = `${cx}px ${cy}px`;
      // end scale: the inside of the "o" (its straight part, inside the outline) must reach every screen edge,
      // measured from where the "o" sits (upper half), not from the screen centre
      const halfW = (o.width - o.height) / 2, halfH = (o.height * (1 - RING)) / 2;
      sMax = 1.03 * Math.max(cx / halfW, (z.width - cx) / halfW, cy / halfH, (z.height - cy) / halfH);
      const r = stage.current!.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      canvas.current!.width = Math.round(r.width * d);
      canvas.current!.height = Math.round(r.height * d);
    }

    // a DOM placeholder's on-screen box (zoom included), in canvas pixels; drawing there keeps it sharp at any zoom
    const box = (el: HTMLElement, st: DOMRect, d: number): Box => {
      const b = el.getBoundingClientRect();
      return { x: (b.left - st.left) * d, y: (b.top - st.top) * d, w: b.width * d, h: b.height * d };
    };

    function frame(now: number) {
      if (!alive || !stage.current) return;
      // standing still with no video playing: nothing to measure or draw this frame
      if (scroller.scrollTop === lastTop && !t0) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const st = stage.current.getBoundingClientRect();
      const run = track.current!.offsetHeight - st.height;
      const p = reduce || run <= 0 ? 0 : clamp(scroller.scrollTop / run);

      if (scroller.scrollTop > 0) loadFrames();
      lastTop = scroller.scrollTop;
      if (scroller.scrollTop < track.current!.offsetHeight) {
        // exponential zoom feels even from start to finish
        const e = ease(clamp((p - 0.04) / 0.66));
        zoom.current!.style.transform = `scale(${Math.pow(sMax, e)})`;
        intro.current!.style.opacity = String(1 - clamp(p / 0.08));
        // fade the whole landing out; the dashboard stack already sits underneath its last screen (no blank gap)
        stage.current!.style.opacity = String(1 - clamp((p - 0.8) / 0.18));

        const d = canvas.current!.width / st.width, W = canvas.current!.width, H = canvas.current!.height;
        g.clearRect(0, 0, W, H);
        // the "o" is a window onto a full-screen truck video: navy at rest, the video fades in as the zoom starts,
        // so the small "o" only shows a glimpse and the growing "o" reveals more
        const R = box(pill.current!, st, d);
        const show = clamp((e - 0.03) / 0.3);
        if (show === 0) t0 = 0;
        else if (!t0) t0 = now; // start from the first frame each time it appears
        const at = reduce ? 0 : Math.floor((now - t0) / (1000 / 12)) % N;
        if (ready[at]) shown = frames[at];
        const im = shown; // the newest ready frame; nothing until the first one is ready (slow phones)
        if (show > 0 && im) {
          const cs = Math.max(W / FW, H / FH); // the road scene fills the screen
          const F: Box = { w: FW * cs, h: FH * cs, x: (W - FW * cs) / 2, y: (H - FH * cs) / 2 };
          g.save();
          g.beginPath();
          g.roundRect(R.x, R.y, R.w, R.h, R.h / 2);
          g.clip();
          g.globalAlpha = show;
          g.drawImage(im, F.x, F.y, F.w, F.h);
          g.restore();
        }
        // light-blue outline of the "o", growing with the zoom
        g.lineWidth = R.h * RING;
        g.strokeStyle = "#8fb0ff";
        g.beginPath();
        g.roundRect(R.x, R.y, R.w, R.h, R.h / 2);
        g.stroke();
      }
      raf = requestAnimationFrame(frame);
    }

    measure();
    addEventListener("resize", measure);
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      removeEventListener("resize", measure);
      if ("cancelIdleCallback" in window) cancelIdleCallback(idle as number);
      clearTimeout(idle as ReturnType<typeof setTimeout>);
    };
  }, []);

  // 420cqh: the zoom plays over ~3.2 screens of scrolling (user asked for ~1 s more than the first 2.2 screens)
  return (
    <div ref={track} className="relative h-[420cqh] motion-reduce:h-[100cqh]">
      {/* flat navy, no glow */}
      <div ref={stage} className="pointer-events-none sticky top-0 z-10 h-[100cqh] overflow-hidden bg-[#0a1430] text-white">
        {/* same faint grid as the dashboard stack below, so the two screens read as one surface */}
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)]" />
        <div ref={zoom} className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center will-change-transform">
          <h1 className="font-semibold leading-[0.95] tracking-[-0.045em] text-[min(12vw,17cqh)]">
            <span className="block">
              M
              <span ref={pill} role="img" aria-label="o (K M Trans truck on the move)" className="mx-[0.04em] inline-block h-[0.72em] w-[2.16em]" />
              ve the
            </span>
            <span className="block text-[#8fb0ff]">Extraordinary.</span>
          </h1>
        </div>
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
        <div ref={intro} className="pointer-events-none absolute inset-x-0 top-[4cqh] flex flex-col items-center gap-3">
          <KmtEmblem className="w-[clamp(64px,7vw,96px)] text-white" />
          <span className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-[13px] text-[#aab7d8]">K M Trans Logistics</span>
        </div>
        <p className="pointer-events-none absolute inset-x-0 bottom-[3cqh] flex flex-col items-center gap-1.5 text-[13px] text-[#aab7d8] motion-reduce:hidden">
          Scroll to enter the dashboard
          <span aria-hidden="true" className="h-7 w-[18px] rounded-full border border-white/30 p-1"><span className="block h-1.5 w-full rounded-full bg-[#8fb0ff]" /></span>
        </p>
      </div>
    </div>
  );
}
