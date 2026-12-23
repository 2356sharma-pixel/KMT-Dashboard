import { type NextRequest, NextResponse } from "next/server";
import { pageOf, SESSION_COOKIE, sessionPages, verifySession } from "@/lib/auth";

// Every page, the legacy dashboards in public/legacy and every API need a signed-in user (ADR-023).
// the emblem is the public company logo, drawn on the sign-in screen
const OPEN = ["/login", "/api/auth/login", "/api/auth/guest", "/api/auth/logout", "/landing/kmt-emblem.png"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (OPEN.includes(pathname)) return NextResponse.next();
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const who = verifySession(token);
  // an account limited to some dashboards (StoredUser.pages): any other dashboard, its legacy file or API is refused
  const pages = who ? sessionPages(token) : null;
  const page = pageOf(pathname);
  if (pages && page && !pages.includes(page)) {
    if (pathname.startsWith("/api/")) return Response.json({ error: "Your account cannot open this dashboard." }, { status: 403 });
    return NextResponse.redirect(new URL(pages[0] === "overview" ? "/" : `/${pages[0]}`, req.url));
  }
  // the guest never gets the Supervisor dashboard, not even its empty page (its data API refuses non-admins too)
  if (who === "guest" && (pathname.startsWith("/legacy/supervisor") || pathname === "/supervisor")) return NextResponse.redirect(new URL("/#overview", req.url));
  if (who) return NextResponse.next();
  if (pathname.startsWith("/api/")) return Response.json({ error: "Please sign in." }, { status: 401 });
  const login = new URL("/login", req.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // everything except Next's own build files and the favicon
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
