import type { NextRequest } from "next/server";
import { checkPassword, createSession, hashPassword, isSetUp, LONG_SESSION_S, SESSION_COOKIE, SHORT_SESSION_S } from "@/lib/auth";
import { sameOrigin } from "@/lib/admin";
import { loadUsers } from "@/services/userStore";

// shortcut: attempt counts live in this server's memory (reset on restart); fine for one local server. Must move to the
// database before Vercel (many short-lived server copies would each keep their own count): TASK-501.
const fails = new Map<string, { n: number; until: number }>();
const MAX_FAILS = 5;
// an unknown username is checked against this, so it takes as long as a wrong password (no guessing names by timing)
const NOBODY = { username: "", ...hashPassword("no such user") };
const LOCK_MS = 10 * 60 * 1000;

// counted per visitor address AND per username: the address header can be faked, the username cannot dodge its own count
const locked = (key: string) => { const f = fails.get(key); return !!f && f.n >= MAX_FAILS && f.until > Date.now(); };
const addFail = (key: string) => { const f = fails.get(key); fails.set(key, { n: f && f.until > Date.now() ? f.n + 1 : 1, until: Date.now() + LOCK_MS }); };
const TOO_MANY = "Too many wrong attempts. Try again in a few minutes.";

const deny = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return deny("Sign in from this site's own page.", 403); // another website cannot sign a visitor in
  if (!isSetUp()) return deny("Sign-in is not set up yet. On the dashboard PC run: npm run user:add -- <username>, then restart the server.", 503);
  const ip = `ip:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`;
  if (locked(ip)) return deny(TOO_MANY, 429);

  const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown; remember?: unknown } | null;
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!username || !password || username.length > 100 || password.length > 200) return deny("Enter your username and password.", 400);
  const name = `user:${username}`;
  if (locked(name)) return deny(TOO_MANY, 429);

  const user = (await loadUsers()).find((u) => u.username === username);
  const ok = checkPassword(user ?? NOBODY, password) && !!user;
  if (!user || !ok) {
    addFail(ip);
    addFail(name);
    return deny("Wrong username or password.", 401);
  }
  fails.delete(ip);
  fails.delete(name);

  const long = body?.remember === true;
  const res = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  const cookie = [
    `${SESSION_COOKIE}=${createSession(user, long ? LONG_SESSION_S : SHORT_SESSION_S)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    // Secure = HTTPS only. ALLOW_HTTP_LOGIN=1 drops it for the office-network server at http://<pc-ip>:3000 (no HTTPS there);
    // the session then travels unencrypted on that network. Never set it on an internet-facing host.
    ...(process.env.NODE_ENV === "production" && process.env.ALLOW_HTTP_LOGIN !== "1" ? ["Secure"] : []),
    ...(long ? [`Max-Age=${LONG_SESSION_S}`] : []), // without it the cookie ends when the browser closes
  ].join("; ");
  res.headers.append("Set-Cookie", cookie);
  res.headers.append("Set-Cookie", "kmt_guest=; Path=/; SameSite=Lax; Max-Age=0"); // a guest who signs in properly
  // display hint for the top bar (the proxy enforces the limit from the signed session)
  res.headers.append("Set-Cookie", user.pages ? `kmt_pages=${user.pages.join(".")}; Path=/; SameSite=Lax` : "kmt_pages=; Path=/; SameSite=Lax; Max-Age=0");
  return res;
}
