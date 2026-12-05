"use client";

import { KmtEmblem } from "@/components/AppNav";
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
/** Straight to the form only when sent back from a page (session ended mid-task); otherwise the welcome always plays (user). */
const skipIntro = () => new URLSearchParams(location.search).has("next");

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

  // welcome greeting, then the rings and Login (straight to the rings with less motion, to the form when sent back mid-task)
  useEffect(() => {
    if (skipIntro() || reduced()) {
      const t = setTimeout(() => setPhase(skipIntro() ? "form" : "on"), 0);
      return () => clearTimeout(t);
    }
    const timers = WORDS.map((_, i) => setTimeout(() => (i < WORDS.length - 1 ? setWord(i + 1) : setPhase("on")), WORD_MS * (i + 1)));
    // the greeting always plays to the end: a stray click or key no longer jumps to the form (user)
    return () => timers.forEach(clearTimeout);
  }, []);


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
    await signIn("/api/auth/login", { username: f.get("username"), password: f.get("password"), remember: f.get("remember") === "on" });
  }

  /** Signs in (with the form, or as guest), then opens the page that sent the user here or Home. */
  async function signIn(url: string, body?: object) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Could not sign in. Try again.");
      const next = new URLSearchParams(location.search).get("next") ?? "/";
      const to = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
      // Home plays the brand intro once after a sign-in (LoginIntro); short-lived so a later visit does not replay it
      if (to === "/") document.cookie = "kmt_intro=1; path=/; max-age=30; samesite=lax";
      location.assign(to);
    } catch (err) {
      setError((err as Error).message === "Failed to fetch" ? "Could not reach the server. Check your connection." : (err as Error).message);
      setBusy(false);
    }
  }

  const input = "h-11 w-full rounded-xl border border-[rgba(13,27,62,0.1)] bg-[#f2f5fb] px-3.5 text-[14px] text-[#0d1b3e] outline-none focus:border-[#1b2a5e] focus:bg-white focus:ring-2 focus:ring-[rgba(36,80,200,0.25)]";
  return (
    <div className="lg-card relative grid md:grid-cols-[1fr_1.1fr]">
      {/* loader: the company logo laid over the card until the dashboard opens; gone again on an error */}
      {busy && (
        <div role="status" aria-label="Signing in" className="absolute inset-0 z-10 grid place-items-center">
          {/* no veil or blur: just the logo on the card; the white glow keeps it readable over both the navy and the white half */}
          <span className="[filter:drop-shadow(0_0_2px_#fff)_drop-shadow(0_0_6px_#fff)]">
            <KmtEmblem className="w-[110px] text-[#0a1430] animate-pulse motion-reduce:animate-none" />
          </span>
        </div>
      )}
      {/* brand side: the emblem and the landing line */}
      <aside className="relative isolate hidden flex-col justify-center gap-6 overflow-hidden bg-[linear-gradient(150deg,#22356f,#0a1430)] p-7 text-white md:flex">
        <KmtEmblem className="pointer-events-none absolute -bottom-6 -right-10 -z-10 w-[85%] text-white opacity-[0.08]" />
        <KmtEmblem className="w-[96px] text-white" />
        <div>
          <p className="text-[32px] font-semibold leading-[1.05] tracking-[-0.7px]">
            Move the <span className="text-[#8fb0ff]">Extraordinary.</span>
          </p>
          <p className="mt-2 text-[13px] text-[#aab7d8]">K M Trans Logistics · Repair Store Gidhani</p>
        </div>
      </aside>
    <form className="p-[22px] sm:p-7" onSubmit={submit} onKeyDown={(e) => {
        // Escape goes back to the intro only when nothing is typed yet, so it never throws away what was entered
        const f = e.currentTarget.elements as unknown as Record<"username" | "password", HTMLInputElement>;
        if (e.key === "Escape" && !f.username.value && !f.password.value) onBack();
      }} aria-labelledby="signin-title">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-[linear-gradient(150deg,#22356f,#0a1430)] text-white" aria-hidden="true">
          <KmtEmblem className="w-[30px]" />
        </span>
        <div>
          <h1 id="signin-title" className="text-[20px] font-semibold leading-tight tracking-[-0.3px]">Welcome back</h1>
          <p className="text-[12.5px] text-[#56627f]">Sign in to KM Trans Fleet Dashboard</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[rgba(179,69,50,0.1)] px-3.5 py-2.5 text-[13px] text-[#b34532]">
          {error}
        </p>
      )}

      <label className="mt-4 block text-[12.5px] text-[#56627f]" htmlFor="username">
        Username
      </label>
      <input id="username" name="username" autoComplete="username" required autoFocus className={`mt-1.5 ${input}`} />

      <label className="mt-3.5 block text-[12.5px] text-[#56627f]" htmlFor="password">
        Password
      </label>
      <div className="relative mt-1.5">
        <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className={`${input} pr-16`} />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-pressed={show}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#2450c8] hover:bg-[rgba(36,80,200,0.12)]"
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>

      <label className="mt-3.5 flex cursor-pointer items-center gap-2 text-[13px]">
        <input type="checkbox" name="remember" className="size-4 accent-[#1b2a5e]" />
        Keep me signed in
      </label>

      <button
        type="submit"
        disabled={busy}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0d1b3e] text-[14px] font-semibold text-white hover:bg-[#22356f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b2a5e] disabled:opacity-60"
      >
        {busy ? "Signing in…" : "Sign in ↗"}
      </button>
      {/* view-only access without an account: no Supervisor dashboard, no Update data (ADR-049) */}
      <button
        type="button"
        disabled={busy}
        onClick={() => signIn("/api/auth/guest")}
        className="mt-2.5 flex h-11 w-full items-center justify-center rounded-full border border-[rgba(13,27,62,0.15)] bg-white text-[14px] font-semibold text-[#0d1b3e] hover:bg-[#f2f5fb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b2a5e] disabled:opacity-60"
      >
        Sign in as guest
      </button>

      <p className="mt-4 text-center text-[12px] text-[#56627f]">Repair Store Gidhani · authorised staff only</p>
      <button type="button" onClick={onBack} className="mx-auto mt-1 block rounded-md px-2 py-1 text-[12.5px] text-[#2450c8] underline underline-offset-2 hover:text-[#0d1b3e]">
        ← Back to intro
      </button>
    </form>
    </div>
  );
}
