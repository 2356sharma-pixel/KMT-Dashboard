import type { NextRequest } from "next/server";
import { checkPassword, createSession, hashPassword, isSetUp, LONG_SESSION_S, SESSION_COOKIE, SHORT_SESSION_S } from "@/lib/auth";
import { loadUsers } from "@/services/userStore";

// shortcut: attempt counts live in this server's memory (reset on restart); fine for one local server, move to the database with Supabase.
const fails = new Map<string, { n: number; until: number }>();
const MAX_FAILS = 5;
// an unknown username is checked against this, so it takes as long as a wrong password (no guessing names by timing)
const NOBODY = { username: "", ...hashPassword("no such user") };
const LOCK_MS = 10 * 60 * 1000;

const deny = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!isSetUp()) return deny("Sign-in is not set up yet. On the dashboard PC run: npm run user:add -- <username>, then restart the server.", 503);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const f = fails.get(ip);
  if (f && f.n >= MAX_FAILS && f.until > Date.now()) return deny("Too many wrong attempts. Try again in a few minutes.", 429);

  const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown; remember?: unknown } | null;
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!username || !password || username.length > 100 || password.length > 200) return deny("Enter your username and password.", 400);

  const user = (await loadUsers()).find((u) => u.username === username);
  const ok = checkPassword(user ?? NOBODY, password) && !!user;
  if (!user || !ok) {
    const n = f && f.until > Date.now() ? f.n + 1 : 1;
    fails.set(ip, { n, until: Date.now() + LOCK_MS });
    return deny("Wrong username or password.", 401);
  }
  fails.delete(ip);

  const long = body?.remember === true;
  const res = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  const cookie = [
    `${SESSION_COOKIE}=${createSession(user.username, long ? LONG_SESSION_S : SHORT_SESSION_S)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(process.env.NODE_ENV === "production" ? ["Secure"] : []),
    ...(long ? [`Max-Age=${LONG_SESSION_S}`] : []), // without it the cookie ends when the browser closes
  ].join("; ");
  res.headers.append("Set-Cookie", cookie);
  return res;
}
