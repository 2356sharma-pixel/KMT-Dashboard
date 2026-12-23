import { SESSION_COOKIE } from "@/lib/auth";

export async function POST() {
  const res = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.headers.append("Set-Cookie", "kmt_guest=; Path=/; SameSite=Lax; Max-Age=0");
  res.headers.append("Set-Cookie", "kmt_pages=; Path=/; SameSite=Lax; Max-Age=0");
  return res;
}
