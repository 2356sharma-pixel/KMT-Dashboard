import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-123456";
});

describe("local sign-in", async () => {
  const { checkPassword, createSession, hashPassword, safeNext, verifySession } = await import("@/lib/auth");

  it("accepts its own session and rejects tampered or expired ones", () => {
    const t = createSession("admin", 60);
    expect(verifySession(t)).toBe("admin");
    const [p, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "boss", exp: 9e9 })).toString("base64url");
    expect(verifySession(`${forged}.${sig}`)).toBeNull();
    expect(verifySession(`${p}.x${sig.slice(1)}`)).toBeNull();
    expect(verifySession(createSession("admin", -1))).toBeNull();
    expect(verifySession(undefined)).toBeNull();
  });

  it("checks passwords against the salted hash", () => {
    const u = { username: "admin", ...hashPassword("correct horse") };
    expect(checkPassword(u, "correct horse")).toBe(true);
    expect(checkPassword(u, "wrong horse")).toBe(false);
  });

  it("only returns to local pages after sign-in", () => {
    expect(safeNext("/po")).toBe("/po");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext(String.raw`/\evil.com`)).toBe("/");
  });
});
