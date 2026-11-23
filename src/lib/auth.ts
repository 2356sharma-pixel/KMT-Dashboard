import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Local sign-in (ADR-023) until Supabase Auth replaces it: users in data/users.json, a signed session cookie.
export const SESSION_COOKIE = "kmt_session";
export const SHORT_SESSION_S = 12 * 60 * 60; // without "Keep me signed in"
export const LONG_SESSION_S = 30 * 24 * 60 * 60; // with it

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET is missing or too short in .env.local. Run `npm run user:add -- <name>` once to create it.");
  return s;
}

/** True once `npm run user:add` has created AUTH_SECRET in .env.local (and the server was restarted). */
export const isSetUp = () => (process.env.AUTH_SECRET?.length ?? 0) >= 32;

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

/** "<base64url payload>.<signature>"; payload = { u: username, exp: unix seconds } */
export function createSession(username: string, seconds: number) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Math.floor(Date.now() / 1000) + seconds })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The signed-in username, or null for a missing, tampered or expired session. */
export function verifySession(token: string | undefined): string | null {
  if (!token || !isSetUp()) return null; // no signing key yet: nobody is signed in
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const want = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { u?: unknown; exp?: unknown };
    return typeof u === "string" && typeof exp === "number" && exp > Date.now() / 1000 ? u : null;
  } catch {
    return null;
  }
}

/** For route handlers: the signed-in username or null (the proxy checks too; this is the second line). */
export async function currentUser() {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

export interface StoredUser {
  username: string;
  salt: string;
  hash: string;
  /** admin can update data; viewer only looks. Missing = admin (the first account was made before roles). */
  role?: "admin" | "viewer";
}

export const isAdmin = (u: StoredUser | undefined) => !!u && (u.role ?? "admin") === "admin";

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("base64url");
  return { salt, hash: scryptSync(password, salt, 64).toString("base64url") };
}

export function checkPassword(user: StoredUser, password: string) {
  const want = Buffer.from(user.hash, "base64url");
  const got = scryptSync(password, user.salt, 64);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** A local path to return to after sign-in; anything else falls back to Home. */
export const safeNext = (next: unknown) => (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
