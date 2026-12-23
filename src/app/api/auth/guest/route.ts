import { createSession, GUEST, isSetUp, SESSION_COOKIE, SHORT_SESSION_S } from "@/lib/auth";

/** "Sign in as guest" (ADR-049): a 12-hour viewer session without a password. Admin-only parts stay closed. */
export async function POST() {
  // closed (user, 2026-12-23): the guest now has an ID and password like any account (ADR-058)
  if (process.env.ALLOW_PASSWORDLESS_GUEST !== "1") return Response.json({ error: "Sign in with the guest ID and password." }, { status: 403 });
  if (!isSetUp()) return Response.json({ error: "Sign-in is not set up yet." }, { status: 503 });
  const res = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  const secure = process.env.NODE_ENV === "production" && process.env.ALLOW_HTTP_LOGIN !== "1" ? "; Secure" : "";
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=${createSession(GUEST, SHORT_SESSION_S)}; Path=/; HttpOnly; SameSite=Lax${secure}`);
  // display hint only (the server checks every admin-only request itself): the top bar hides the admin-only link
  res.headers.append("Set-Cookie", `kmt_guest=1; Path=/; SameSite=Lax${secure}`);
  res.headers.append("Set-Cookie", "kmt_pages=; Path=/; SameSite=Lax; Max-Age=0");
  return res;
}
