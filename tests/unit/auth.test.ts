import { beforeAll, describe, expect, it, vi } from "vitest";

// currentUser reads the cookie and the account file: both replaced here
const jar = { token: "" };
let users: { username: string; salt: string; hash: string }[] = [];
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) }) }));
vi.mock("@/services/userStore", () => ({ loadUsers: async () => users }));

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-123456";
});

describe("local sign-in", async () => {
  const { checkPassword, createSession, currentUser, hashPassword, safeNext, verifySession } = await import("@/lib/auth");
  const admin = { username: "admin", ...hashPassword("correct horse") };

  it("accepts its own session and rejects tampered or expired ones", () => {
    const t = createSession(admin, 60);
    expect(verifySession(t)).toBe("admin");
    const [p, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "boss", exp: 9e9 })).toString("base64url");
    expect(verifySession(`${forged}.${sig}`)).toBeNull();
    expect(verifySession(`${p}.x${sig.slice(1)}`)).toBeNull();
    expect(verifySession(createSession(admin, -1))).toBeNull();
    expect(verifySession(undefined)).toBeNull();
  });

  it("signs out a removed account or an old password at once", async () => {
    users = [admin];
    jar.token = createSession(admin, 60);
    expect(await currentUser()).toBe("admin");
    users = [{ ...admin, ...hashPassword("new password") }]; // password changed
    expect(await currentUser()).toBeNull();
    users = []; // account removed
    jar.token = createSession(admin, 60);
    expect(await currentUser()).toBeNull();
  });

  it("checks passwords against the salted hash", () => {
    expect(checkPassword(admin, "correct horse")).toBe(true);
    expect(checkPassword(admin, "wrong horse")).toBe(false);
  });

  it("only returns to local pages after sign-in", () => {
    expect(safeNext("/po")).toBe("/po");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext(String.raw`/\evil.com`)).toBe("/");
  });
});

describe("guest sign-in (ADR-049)", () => {
  it("a guest session is signed in, never an admin, and cannot be made by password", async () => {
    const { createSession, currentUser, GUEST, checkPassword, SHORT_SESSION_S } = await import("@/lib/auth");
    const { currentAdmin } = await import("@/lib/admin");
    users = [];
    jar.token = createSession(GUEST, SHORT_SESSION_S);
    expect(await currentUser()).toBe("guest");
    expect(await currentAdmin()).toBeNull();
    // even if an account named "guest" were added as admin, the guest session stays a non-admin
    users = [{ username: "guest", salt: "guest", hash: "x", role: "admin" } as never];
    expect(await currentAdmin()).toBeNull();
    expect(checkPassword(GUEST, "")).toBe(false);
    expect(checkPassword(GUEST, "anything")).toBe(false);
  });
});
