// Security probes against the isolated test copy (docs/TEST_PLAN.md): real lockout, upload abuse, headers, sessions.
// Usage: node tests/browser/security.cjs [lan base]  — BASE defaults to http://localhost:3100; the optional second address
// is this PC's network address (http://<pc-ip>:3100), used to see whether two visitors share one lockout count.
const pw = require(process.cwd() + "/node_modules/playwright");
const B = process.env.BASE || "http://localhost:3100";
const LAN = process.argv[2];
const R = [];
const check = (area, name, ok, detail = "") => { R.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  [${area}] ${name}${detail ? "  — " + detail : ""}`); };
const ADMIN = ["e2e-admin", "e2e-test-password-admin"], VIEWER = ["e2e-viewer", "e2e-test-password-viewer"];
const xlsx = Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.alloc(200)]); // starts like a real workbook

(async () => {
  const req = await pw.request.newContext();
  const login = (base, [u, p], headers = {}) => req.post(base + "/api/auth/login", { data: { username: u, password: p }, headers });

  // ---- headers and cookie flags
  const page = await req.get(B + "/login");
  const h = page.headers();
  check("Headers", "Frames only from this site", h["x-frame-options"] === "SAMEORIGIN" && /frame-ancestors 'self'/.test(h["content-security-policy"] || ""));
  check("Headers", "No plug-ins, no foreign base, forms post here", /object-src 'none'/.test(h["content-security-policy"]) && /base-uri 'self'/.test(h["content-security-policy"]) && /form-action 'self'/.test(h["content-security-policy"]));
  check("Headers", "No type guessing, short referrer, no camera/mic/location", h["x-content-type-options"] === "nosniff" && h["referrer-policy"] === "strict-origin-when-cross-origin" && /camera=\(\)/.test(h["permissions-policy"] || ""));
  check("Headers", "Framework not announced", !h["x-powered-by"]);
  const ok = await login(B, ADMIN);
  const sc = ok.headers()["set-cookie"] || "";
  check("Session", "Cookie is HttpOnly and SameSite=Lax", /HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc), sc.replace(/=[^;]+/, "=…").slice(0, 80));

  // ---- signed-out and tampered sessions
  const anon = await pw.request.newContext();
  for (const api of ["/api/po", "/api/supervisor", "/api/ancillary", "/api/part-awaiting", "/api/part-life", "/api/update"]) {
    check("Signed out", `${api} refused`, (await anon.get(B + api)).status() === 401);
  }
  const legacy = await anon.get(B + "/legacy/po.html", { maxRedirects: 0 });
  check("Signed out", "Dashboard pages send to login", legacy.status() === 307 && /\/login/.test(legacy.headers().location || ""));
  const token = /kmt_session=([^;]+)/.exec(sc)?.[1] || /=([^;]+)/.exec(sc)?.[1] || "";
  const cookieName = sc.split("=")[0];
  const flip = token.slice(0, -2) + (token.at(-2) === "A" ? "B" : "A") + token.at(-1);
  const forged = await anon.get(B + "/api/po", { headers: { cookie: `${cookieName}=${flip}` } });
  check("Session", "A changed session cookie is refused", forged.status() === 401);
  const made = await anon.get(B + "/api/po", { headers: { cookie: `${cookieName}=admin` } });
  check("Session", "A made-up session cookie is refused", made.status() === 401);

  // ---- uploads (admin session in `req`, viewer in its own context)
  const up = (ctx, id, name, buf, extra = {}, headers = {}) =>
    ctx.post(`${B}/api/update/${id}/upload`, { multipart: { file: { name, mimeType: "application/octet-stream", buffer: buf }, ...extra }, headers });
  const viewer = await pw.request.newContext();
  await viewer.post(B + "/api/auth/login", { data: { username: VIEWER[0], password: VIEWER[1] } });
  check("Uploads", "Viewer cannot upload", (await up(viewer, "po", "x.xlsx", xlsx)).status() === 403);
  check("Uploads", "Another website cannot upload (cross-site request)", (await up(req, "po", "x.xlsx", xlsx, {}, { origin: "http://evil.example" })).status() === 403);
  check("Uploads", "Unknown dashboard refused", (await up(req, "nope", "x.xlsx", xlsx)).status() === 404);
  check("Uploads", "A program file is refused (.exe)", (await up(req, "po", "tool.exe", Buffer.from("MZ" + "\0".repeat(100)))).status() === 400);
  const fake = await up(req, "po", "report.xlsx", Buffer.from("MZ this is a program renamed to xlsx"));
  check("Uploads", "A renamed non-Excel file is refused (content checked)", fake.status() === 400, (await fake.json()).error);
  const trav = await up(req, "po", "..\\..\\..\\evil.xlsx", xlsx);
  const saved = trav.ok() ? (await trav.json()).saved : "";
  check("Uploads", "A folder-escaping name is cut to a bare file name", !trav.ok() || (!/[\\/]|\.\./.test(saved)), `saved as: ${saved || (await trav.text()).slice(0, 60)}`);
  check("Uploads", "Replacing a file not in the folder is refused", (await up(req, "po", "y.xlsx", xlsx, { replace: "../../data/users.json" })).status() === 400);
  const big = await up(req, "po", "big.xlsx", Buffer.concat([xlsx, Buffer.alloc(101 * 1024 * 1024)]));
  check("Uploads", "A file over 100 MB is refused", big.status() === 400 || big.status() === 413, `status ${big.status()}`);

  // ---- real lockout (last: it locks the test accounts for 10 minutes)
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await login(B, [VIEWER[0], "wrong-" + i])).status());
  check("Lockout", "After 5 wrong passwords the 6th try is refused", codes.slice(0, 5).every((c) => c === 401) && codes[5] === 429, codes.join(","));
  check("Lockout", "While locked, even the right password is refused", (await login(B, VIEWER)).status() === 429);
  check("Lockout", "A faked visitor address does not lift the username lock", (await login(B, VIEWER, { "x-forwarded-for": "10.9.8.7" })).status() === 429);
  // another person signing in from another computer must not be shut out by someone else's mistakes
  if (LAN) {
    const other = await login(LAN, ADMIN);
    check("Lockout", "Another user on another computer can still sign in", other.status() === 200, `status ${other.status()} via ${LAN}`);
  }
  // by design: the computer itself is also locked, so one PC cannot try many usernames (ADR-023); 10 minutes
  const same = await login(B, ADMIN);
  check("Lockout", "The same computer is locked too, for every user (by design)", same.status() === 429, `status ${same.status()}`);

  const failed = R.filter((x) => !x).length;
  console.log(`SUMMARY: ${R.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
