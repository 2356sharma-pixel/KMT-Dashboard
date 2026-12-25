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

/**
 * Built-in guest (ADR-049): "Sign in as guest" without a password. A viewer, so never an admin: no Update data, no
 * Supervisor dashboard. Not in data/users.json and its empty hash never matches a password, so it only comes from
 * /api/auth/guest. Its sessions carry the version "guest".
 */
export const GUEST: StoredUser = { username: "guest", salt: "guest", hash: "", role: "viewer" };

/** Changes when the password changes (new salt), so older sessions stop working. */
const passwordVersion = (u: StoredUser) => u.salt.slice(0, 8);

/** "<base64url payload>.<signature>"; payload = { u: username, exp: unix seconds, v: password version, p?: allowed pages } */
export function createSession(user: StoredUser, seconds: number) {
  const payload = Buffer.from(JSON.stringify({ u: user.username, exp: Math.floor(Date.now() / 1000) + seconds, v: passwordVersion(user), ...(user.pages ? { p: user.pages } : {}) })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The dashboards a verified session may open (signed into it at sign-in), or null for all. */
export function sessionPages(token: string | undefined): string[] | null {
  try {
    const { p } = JSON.parse(Buffer.from((token ?? "").split(".")[0], "base64url").toString()) as { p?: unknown };
    return Array.isArray(p) ? p.map(String) : null;
  } catch {
    return null;
  }
}

/** Dashboard id of a page, legacy file or API path ("overview" for Home), or null for anything shared (login, assets). */
export function pageOf(pathname: string): string | null {
  if (pathname === "/") return "overview";
  const m = pathname.match(/^\/(?:api\/|legacy\/)?(part-life|part-awaiting|ancillary|po|demand|supervisor|update)(?:[/.]|$)/);
  return m ? m[1] : null;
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

/**
 * For pages and route handlers: the signed-in username, or null. Unlike the proxy's quick check, this also needs the
 * account to still exist with the same password, so removing an account or changing its password signs it out at once.
 */
export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const name = verifySession(token);
  if (!name) return null;
  const { loadUsers } = await import("@/services/userStore"); // file access stays out of the proxy
  // a stored "guest" account (with a password, ADR-058) wins over the old built-in passwordless guest
  const user = (await loadUsers()).find((u) => u.username === name) ?? (name === GUEST.username ? GUEST : undefined);
  const { v } = JSON.parse(Buffer.from(token!.split(".")[0], "base64url").toString()) as { v?: unknown };
  return user && v === passwordVersion(user) ? name : null;
}

export interface StoredUser {
  username: string;
  salt: string;
  hash: string;
  /** admin can update data; viewer only looks. Missing = admin (the first account was made before roles). */
  role?: "admin" | "viewer";
  /** only these dashboards ("po", "part-life", "part-awaiting", "ancillary", "supervisor", "overview"); missing = all */
  pages?: string[];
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
