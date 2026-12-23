import { describe, expect, it } from "vitest";
import { sameOrigin } from "@/lib/admin";

// the server sees itself as localhost; visitors on the office network use the PC's name or IP
const req = (host: string, origin?: string) =>
  new Request("http://localhost:3000/api/update/po/upload", { method: "POST", headers: { host, ...(origin ? { origin } : {}) } });

describe("sameOrigin (admin changes must come from this site's own pages)", () => {
  it("accepts the site opened by computer name or IP from another PC", () => {
    expect(sameOrigin(req("maintenance1:3000", "http://maintenance1:3000"))).toBe(true);
    expect(sameOrigin(req("192.168.2.136:3000", "http://192.168.2.136:3000"))).toBe(true);
  });
  it("refuses a request sent from another website", () => {
    expect(sameOrigin(req("maintenance1:3000", "http://evil.example"))).toBe(false);
    expect(sameOrigin(req("maintenance1:3000", "http://maintenance1:4000"))).toBe(false);
    expect(sameOrigin(req("maintenance1:3000", "null"))).toBe(false);
  });
  it("accepts requests without an Origin (not sent by a browser page; the admin cookie still decides)", () => {
    expect(sameOrigin(req("maintenance1:3000"))).toBe(true);
  });
});

import { pageOf } from "@/lib/auth";
describe("pageOf: which dashboard a path belongs to (account limits)", () => {
  it("maps pages, legacy files and APIs", () => {
    expect(["/", "/po", "/legacy/po.html", "/api/po", "/part-life", "/api/part-life/12", "/legacy/part-awaiting.html", "/update", "/login", "/landing/kmt-emblem.png", "/poster"].map(pageOf))
      .toEqual(["overview", "po", "po", "po", "part-life", "part-life", "part-awaiting", "update", null, null, null]);
  });
});
