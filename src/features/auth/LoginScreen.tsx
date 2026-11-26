"use client";

import { useEffect, useRef, useState } from "react";
import "./login.css";

const WORDS = ["नमस्ते", "வணக்கம்", "Welcome"];
const WORD_MS = 900;
const LEAVE_MS = 1100;

// [radius, font size, phrase, big?, seconds per turn] in a 1000 × 1000 box
// words follow our own dashboards (Home cards)
const RINGS: [number, number, string, boolean, number][] = [
  [470, 66, "KEEP EVERY TRUCK ON THE ROAD · ", true, 120],
  [388, 30, "PART LIFE · ANCILLARY VENDORS · VEHICLE HOLD FOR PARTS · PO DASHBOARD · SUPERVISOR PERFORMANCE · ", false, 95],
  [326, 27, "K M TRANS LOGISTICS · REPAIR STORE GIDHANI · ", false, 80],
  [270, 23, "COST PER KM · PARTS TO ORDER · CRITICAL PARTS · COMEBACKS · ", false, 65],
  [220, 19, "JOBSHEETS · TURNAROUND TIME · VEHICLES ON HOLD · VENDOR SCORES · ", false, 52],
  [176, 15, "ALL DASHBOARDS IN ONE PLACE · ", false, 40],
];

type Phase = "greet" | "on" | "leaving" | "form";
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const SEEN_KEY = "kmtIntroSeen";
/** Straight to the form when sent back from a page (session ended mid-task) or when this browser has seen the intro. */
function skipIntro() {
  if (new URLSearchParams(location.search).has("next")) return true;
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

/** Text rings from the design reference: each phrase repeated to fill its circle exactly. */
function Rings() {
  return (
    <svg viewBox="0 0 1000 1000" className="lg-rings" aria-hidden="true">
      <defs>
        {RINGS.map(([r]) => (
          <path key={r} id={`ring-${r}`} d={`M500,${500 - r} a${r},${r} 0 1,1 0,${2 * r} a${r},${r} 0 1,1 0,${-2 * r}`} />
        ))}
      </defs>
      {RINGS.map(([r, size, phrase, big, secs]) => {
        const length = 2 * Math.PI * r;
        const times = Math.max(1, Math.round(length / (phrase.length * size * 0.62)));
        return (
          <g key={r} className="lg-ring" style={{ animationDuration: `${secs}s` }}>
            <text className={big ? "lg-big" : "lg-dim"} fontSize={size} opacity={big ? 1 : 0.32 + (r - 176) / 900}>
              <textPath href={`#ring-${r}`} textLength={length} lengthAdjust="spacing">
                {phrase.repeat(times)}
              </textPath>
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function LoginScreen() {
  const [phase, setPhase] = useState<Phase>("greet");
  const [word, setWord] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const loginBtn = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  // closing the card puts keyboard focus back on the Login button
  useEffect(() => {
    if (phase === "on" && returning.current) {
      returning.current = false;
      loginBtn.current?.focus();
    }
  }, [phase]);

  // greeting, then the rings (straight to the rings when the user prefers less motion, straight to the form for returning staff)
  useEffect(() => {
    if (skipIntro() || reduced()) {
      const t = setTimeout(() => setPhase(skipIntro() ? "form" : "on"), 0);
      return () => clearTimeout(t);
    }
    const timers = WORDS.map((_, i) => setTimeout(() => (i < WORDS.length - 1 ? setWord(i + 1) : setPhase("on")), WORD_MS * (i + 1)));
    // a click or key skips the greeting
    const skip = () => setPhase((p) => (p === "greet" ? "form" : p));
    addEventListener("pointerdown", skip, { once: true });
    addEventListener("keydown", skip, { once: true });
    return () => (timers.forEach(clearTimeout), removeEventListener("pointerdown", skip), removeEventListener("keydown", skip));
  }, []);

  // after the first sign-in screen, this browser goes straight to the form next time
  useEffect(() => {
    if (phase !== "form") return;
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {}
  }, [phase]);

  // rings lean toward the pointer
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (stage.current?.closest(".lg-form")) return; // no tilt behind the form: it would redraw the blurred rings
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = e.clientX / innerWidth - 0.5;
        const y = e.clientY / innerHeight - 0.5;
        stage.current?.style.setProperty("--ry", `${(x * 16).toFixed(2)}deg`);
        stage.current?.style.setProperty("--rx", `${(-y * 16).toFixed(2)}deg`);
      });
    };
    addEventListener("pointermove", move);
    return () => (removeEventListener("pointermove", move), cancelAnimationFrame(raf));
  }, []);

  const open = () => {
    setPhase("leaving");
    setTimeout(() => setPhase("form"), reduced() ? 0 : LEAVE_MS);
  };

  return (
    <div className={`lg-screen ${phase === "greet" ? "" : `lg-${phase}`}`}>
      {phase === "greet" && (
        <div className="lg-greet" aria-live="polite">
          <span key={word} className="lg-word" lang={["hi", "ta", "en"][word]}>
            {WORDS[word]}
          </span>
        </div>
      )}
      <div className="lg-tilt">
        <div ref={stage} className="lg-stage">
          <Rings />
        </div>
      </div>
      {phase !== "form" && (
        <div className="lg-centre">
          <button ref={loginBtn} type="button" className="lg-login" onClick={open} disabled={phase !== "on"} tabIndex={phase === "on" ? 0 : -1}>
            Login
          </button>
        </div>
      )}
      {phase === "form" && (
        <div className="lg-cardwrap">
          <SignInCard onBack={() => ((returning.current = true), setPhase("on"))} />
        </div>
      )}
    </div>
  );
}

function SignInCard({ onBack }: { onBack: () => void }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: f.get("username"), password: f.get("password"), remember: f.get("remember") === "on" }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Could not sign in. Try again.");
      const next = new URLSearchParams(location.search).get("next") ?? "/";
      location.assign(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
    } catch (err) {
      setError((err as Error).message === "Failed to fetch" ? "Could not reach the server. Check your connection." : (err as Error).message);
      setBusy(false);
    }
  }

  const input = "h-11 w-full rounded-xl border border-[rgba(20,22,20,0.1)] bg-[#f4f4ee] px-3.5 text-[14px] text-[#141614] outline-none focus:border-[#5f806b] focus:bg-white focus:ring-2 focus:ring-[rgba(95,128,107,0.25)]";
  return (
    <form className="lg-card" onSubmit={submit} onKeyDown={(e) => {
        // Escape goes back to the intro only when nothing is typed yet, so it never throws away what was entered
        const f = e.currentTarget.elements as unknown as Record<"username" | "password", HTMLInputElement>;
        if (e.key === "Escape" && !f.username.value && !f.password.value) onBack();
      }} aria-labelledby="signin-title">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-[#5f806b] text-white" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="size-[20px] [fill:none] [stroke:currentColor] [stroke-width:1.8] [stroke-linecap:round] [stroke-linejoin:round]">
            <path d="M3 16V8h11v8M14 11h4l3 3v2h-7" />
            <circle cx="7" cy="17" r="2" />
            <circle cx="17" cy="17" r="2" />
          </svg>
        </span>
        <div>
          <h1 id="signin-title" className="text-[18px] font-semibold leading-tight">Sign in</h1>
          <p className="text-[12.5px] text-[#676a63]">KM Trans Fleet Dashboard</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[rgba(179,69,50,0.1)] px-3.5 py-2.5 text-[13px] text-[#b34532]">
          {error}
        </p>
      )}

      <label className="mt-4 block text-[12.5px] text-[#676a63]" htmlFor="username">
        Username
      </label>
      <input id="username" name="username" autoComplete="username" required autoFocus className={`mt-1.5 ${input}`} />

      <label className="mt-3.5 block text-[12.5px] text-[#676a63]" htmlFor="password">
        Password
      </label>
      <div className="relative mt-1.5">
        <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className={`${input} pr-16`} />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-pressed={show}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#4a6b57] hover:bg-[rgba(95,128,107,0.12)]"
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>

      <label className="mt-3.5 flex cursor-pointer items-center gap-2 text-[13px]">
        <input type="checkbox" name="remember" className="size-4 accent-[#5f806b]" />
        Keep me signed in
      </label>

      <button
        type="submit"
        disabled={busy}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#141614] text-[14px] font-semibold text-white hover:bg-[#2a2d29] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5f806b] disabled:opacity-60"
      >
        {busy ? "Signing in…" : "Sign in ↗"}
      </button>

      <p className="mt-4 text-center text-[12px] text-[#676a63]">Repair Store Gidhani · authorised staff only</p>
      <button type="button" onClick={onBack} className="mx-auto mt-1 block rounded-md px-2 py-1 text-[12.5px] text-[#4a6b57] underline underline-offset-2 hover:text-[#141614]">
        ← Back to intro
      </button>
    </form>
  );
}
