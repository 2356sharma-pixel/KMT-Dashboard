// Login page: tests from every angle (node tests/browser/login.cjs [screenshot dir]). Sign-in replies are simulated in the browser (no real wrong attempts reach the server).
const fs = require("fs");
const pw = require(process.cwd() + "/node_modules/playwright");
const S = require("path").resolve(process.argv[2] || require("os").tmpdir() + "/kmt-e2e/shots");
fs.mkdirSync(S, { recursive: true });
const B = process.env.BASE || "http://localhost:3100";
const AXE = fs.readFileSync(process.cwd() + "/node_modules/axe-core/axe.min.js", "utf8");
const R = [];
const check = (area, name, ok, detail = "") => { R.push([area, name, !!ok, detail]); console.log(`${ok ? "PASS" : "FAIL"}  [${area}] ${name}${detail ? "  — " + detail : ""}`); };

const loginReady = (p) => p.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Login"); return b && !b.disabled; }, null, { timeout: 30000 });
async function open(p, url = "/login") {
  for (let i = 0; i < 3; i++) { try { await p.goto(B + url, { waitUntil: "load", timeout: 120000 }); break; } catch (e) { if (i === 2) throw e; } }
  if (url.includes("next=")) await p.waitForSelector("#username", { timeout: 30000 }); // sent back from a page: form at once
  else await loginReady(p);
}
async function toCard(p) { if (await p.locator("#username").count()) return; await p.getByRole("button", { name: "Login" }).click(); await p.waitForSelector("#username"); }
const centre = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { dx: Math.round(r.left + r.width / 2 - innerWidth / 2), dy: Math.round(r.top + r.height / 2 - innerHeight / 2) }; });

(async () => {
  // ---------- 1. browsers
  const engines = [["Chrome (Chromium)", pw.chromium, {}], ["Microsoft Edge", pw.chromium, { channel: "msedge" }], ["Firefox", pw.firefox, {}], ["Safari engine (WebKit)", pw.webkit, {}]];
  for (const [name, type, opt] of engines) {
    let b;
    try { b = await type.launch(opt); } catch (e) { check("Browsers", name, false, "could not start: " + e.message.slice(0, 80)); continue; }
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
    const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
    try {
      await p.goto(B + "/login", { waitUntil: "load", timeout: 120000 });
      const sawWelcome = await p.waitForSelector("text=Welcome", { timeout: 8000 }).then(() => true).catch(() => false);
      await loginReady(p);
      const c = await centre(p, ".lg-login");
      const t1 = await p.$eval(".lg-ring", (e) => getComputedStyle(e).transform); await p.waitForTimeout(700);
      const t2 = await p.$eval(".lg-ring", (e) => getComputedStyle(e).transform);
      await p.screenshot({ path: `${S}/all-${name.split(" ")[0]}-rings.png` });
      await toCard(p); await p.waitForTimeout(500);
      await p.screenshot({ path: `${S}/all-${name.split(" ")[0]}-card.png` });
      check("Browsers", name, sawWelcome && Math.abs(c.dx) <= 2 && Math.abs(c.dy) <= 2 && t1 !== t2 && errs.length === 0,
        `greeting ${sawWelcome ? "ok" : "missing"}, button centre off by ${c.dx},${c.dy}px, rings ${t1 !== t2 ? "spinning" : "NOT moving"}, card ok, errors ${errs.length}`);
    } catch (e) { check("Browsers", name, false, e.message.slice(0, 120)); }
    await b.close();
  }

  const b = await pw.chromium.launch();
  // ---------- 2. screen sizes (+ 200% zoom = half the CSS size)
  for (const [name, w, h] of [["small phone 320×568", 320, 568], ["phone 390×844", 390, 844], ["phone landscape 844×390", 844, 390], ["tablet 768×1024", 768, 1024], ["laptop 1366×768", 1366, 768], ["full HD 1920×1080", 1920, 1080], ["2K 2560×1440", 2560, 1440], ["200% zoom on laptop", 683, 384]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
    await open(p);
    const c = await centre(p, ".lg-login");
    const hs1 = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    await toCard(p);
    const card = await p.$eval(".lg-card", (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    const wrapScrolls = await p.$eval(".lg-cardwrap", (e) => e.scrollHeight > e.clientHeight);
    // the last control must be reachable (visible, or by scrolling the wrapper)
    await p.locator("text=Back to intro").scrollIntoViewIfNeeded();
    const backVisible = await p.locator("text=Back to intro").isVisible();
    const hs2 = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const fits = card.left >= 0 && card.right <= w + 0.5 && (card.bottom <= h + 0.5 || wrapScrolls);
    await p.screenshot({ path: `${S}/all-size-${w}x${h}.png` });
    check("Screen sizes", name, Math.abs(c.dx) <= 2 && Math.abs(c.dy) <= 2 && !hs1 && !hs2 && fits && backVisible, `button centre off ${c.dx},${c.dy}px, card ${fits ? "fits" : "CUT OFF"}${wrapScrolls ? " (scrolls)" : ""}, sideways scroll ${hs1 || hs2 ? "YES" : "no"}`);
    await p.close();
  }

  // ---------- 3. keyboard only
  {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
    await open(p);
    await p.keyboard.press("Tab");
    const f0 = await p.evaluate(() => document.activeElement.textContent.trim());
    check("Keyboard", "Tab reaches the Login button", f0 === "Login", `focused: "${f0}"`);
    const ring = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" && s.outlineWidth !== "0px"; });
    check("Keyboard", "Focus ring visible on Login", ring);
    await p.keyboard.press("Enter"); await p.waitForSelector("#username");
    await p.waitForTimeout(300);
    const f1 = await p.evaluate(() => document.activeElement.id);
    check("Keyboard", "Enter opens the card, cursor in Username", f1 === "username", `focused: ${f1}`);
    const order = [];
    for (let i = 0; i < 6; i++) { await p.keyboard.press("Tab"); order.push(await p.evaluate(() => { const a = document.activeElement; const s = getComputedStyle(a); const vis = (s.outlineStyle !== "none" && s.outlineWidth !== "0px") || s.boxShadow !== "none"; return (a.id || a.getAttribute("aria-label") || a.name || a.textContent.trim()) + (vis ? "" : " (NO FOCUS RING)"); })); }
    check("Keyboard", "Tab order through the form", order.join(" → ") === "password → Show password → remember → Sign in ↗ → Sign in as guest → ← Back to intro", order.join(" → "));
    await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    const back = await p.getByRole("button", { name: "Login" }).isVisible();
    const f2 = await p.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.tagName);
    check("Keyboard", "Escape closes the card when nothing is typed", back, "");
    check("Keyboard", "After closing, focus returns to Login", f2 === "Login", `focused: ${f2}`);
    await p.close();
  }

  // ---------- 4. accessibility (axe) + labels
  {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
    await open(p);
    const scan = async (label) => { await p.addScriptTag({ content: AXE }); const r = await p.evaluate(async () => (await axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length})`)); check("Accessibility", `axe scan: ${label}`, r.length === 0, r.join("; ") || "no violations"); };
    await scan("rings + Login button");
    await toCard(p);
    await p.waitForTimeout(500);
    await scan("Sign in card");
    const labels = await p.evaluate(() => ["username", "password"].map((id) => !!document.querySelector(`label[for=${id}]`)));
    check("Accessibility", "Username and Password have labels", labels.every(Boolean));
    const title = await p.title();
    check("Accessibility", "Page title", /Sign in/.test(title), title);
    await p.close();
    const g = await b.newPage();
    await g.goto(B + "/login", { waitUntil: "domcontentloaded" });
    const live = await g.waitForSelector("[aria-live] [lang]", { timeout: 8000 }).then(async (e) => e.getAttribute("lang")).catch(() => null);
    check("Accessibility", "Greeting is announced, with its language", !!live, `lang=${live}`);
    await g.close();
  }

  // ---------- 5. reduced motion
  {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
    const t0 = Date.now(); await open(p); const ready = Date.now() - t0;
    const anim = await p.$eval(".lg-ring", (e) => getComputedStyle(e).animationName);
    await p.mouse.move(1200, 100); await p.waitForTimeout(300);
    const tilt = await p.$eval(".lg-stage", (e) => e.style.getPropertyValue("--ry"));
    check("Reduced motion", "No greeting delay, no spinning, no tilting", anim === "none" && !tilt, `Login usable after ${ready} ms, ring animation: ${anim}, tilt: ${tilt || "none"}`);
    await p.close();
  }

  // ---------- 6. every sign-in result (server replies simulated)
  const form = async (reply, opts = {}) => {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
    const calls = [];
    await p.route("**/api/auth/login", async (route) => { calls.push(route.request().postDataJSON()); await reply(route); });
    if (opts.pages) for (const [pat, txt] of opts.pages) await p.route(pat, (r) => (r.request().resourceType() === "document" ? r.fulfill({ status: 200, contentType: "text/html", body: txt }) : r.continue()));
    await open(p, opts.url ?? "/login"); await toCard(p);
    return { p, calls };
  };
  const errorText = (p) => p.locator(".lg-card [role=alert]").innerText({ timeout: 5000 }).catch(() => "");
  {
    const { p, calls } = await form((r) => r.fulfill({ status: 401, json: { error: "x" } }));
    await p.getByRole("button", { name: /^Sign in ↗$|^Signing in/ }).click(); await p.waitForTimeout(400);
    const invalid = await p.$eval("#username", (e) => !e.validity.valid);
    check("Sign-in results", "Empty fields: not sent, browser asks to fill in", calls.length === 0 && invalid, `requests sent: ${calls.length}`);
    await p.close();
  }
  for (const [name, reply, want] of [
    ["Wrong password", (r) => r.fulfill({ status: 401, json: { error: "Wrong username or password." } }), "Wrong username or password."],
    ["Locked after 5 tries", (r) => r.fulfill({ status: 429, json: { error: "Too many wrong attempts. Try again in a few minutes." } }), "Too many wrong attempts"],
    ["Sign-in not set up", (r) => r.fulfill({ status: 503, json: { error: "Sign-in is not set up yet." } }), "not set up"],
    ["Server unreachable", (r) => r.abort("failed"), "Could not reach the server"],
    ["Server error without message", (r) => r.fulfill({ status: 500, body: "boom" }), "Could not sign in"],
  ]) {
    const { p } = await form(reply);
    await p.fill("#username", "someone"); await p.fill("#password", "password1"); await p.getByRole("button", { name: /^Sign in ↗$|^Signing in/ }).click();
    const t = await errorText(p);
    const still = await p.getByRole("button", { name: /^Sign in ↗$|^Signing in/ }).isEnabled();
    check("Sign-in results", name, t.includes(want) && still, `message: "${t}"`);
    await p.close();
  }
  {
    const { p, calls } = await form(async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.fulfill({ status: 200, json: { ok: true } }); }, { url: "/login?next=%2Fpo", pages: [["**/po", "<p>PO PAGE</p>"]] });
    await p.fill("#username", "  Admin "); await p.fill("#password", "password1"); await p.check("input[name=remember]");
    await p.getByRole("button", { name: /^Sign in ↗$|^Signing in/ }).click(); await p.waitForTimeout(300);
    const busy = await p.locator(".lg-card button[type=submit]").evaluate((e) => [e.disabled, e.textContent]);
    check("Sign-in results", "Slow server: button shows Signing in… and can't be pressed twice", busy[0] && busy[1].includes("Signing in"), `${busy[1]}, disabled=${busy[0]}`);
    await p.waitForURL("**/po", { timeout: 8000 }).catch(() => {});
    check("Sign-in results", "Success returns to the page you asked for", new URL(p.url()).pathname === "/po", p.url());
    check("Sign-in results", "Keep me signed in is sent", calls[0]?.remember === true, JSON.stringify({ remember: calls[0]?.remember }));
    await p.close();
  }
  for (const evil of ["//evil.example", "https://evil.example", "/\\evil.example"]) {
    const { p } = await form((r) => r.fulfill({ status: 200, json: { ok: true } }), { url: "/login?next=" + encodeURIComponent(evil), pages: [[B + "/", "<p>HOME</p>"]] });
    await p.route("**evil.example**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "EVIL" }));
    await p.fill("#username", "a"); await p.fill("#password", "password1"); await p.getByRole("button", { name: /^Sign in ↗$|^Signing in/ }).click();
    await p.waitForLoadState("load"); await p.waitForTimeout(800);
    const u = new URL(p.url());
    check("Sign-in results", `Unsafe return link ${evil} is ignored`, u.host === new URL(B).host, p.url());
    await p.close();
  }
  {
    const { p } = await form((r) => r.fulfill({ status: 401, json: { error: "x" } }));
    await p.fill("#password", "secret123");
    const t0 = await p.getAttribute("#password", "type"); await p.getByRole("button", { name: "Show password" }).click();
    const t1 = await p.getAttribute("#password", "type"); const pressed = await p.getAttribute("button[aria-pressed]", "aria-pressed");
    check("Sign-in results", "Show / Hide password", t0 === "password" && t1 === "text" && pressed === "true", `${t0} → ${t1}, aria-pressed=${pressed}`);
    await p.close();
  }

  // ---------- 6b. returning staff, typed text, rings behind the form
  {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
    let t0 = Date.now();
    await p.goto(B + "/login?next=%2Fpo", { waitUntil: "load", timeout: 120000 });
    await p.waitForSelector("#username", { timeout: 30000 });
    check("Returning staff", "Sent back from a page: form at once, no greeting", Date.now() - t0 < 2500, `form after ${Date.now() - t0} ms`);
    await p.fill("#username", "someone"); await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    check("Returning staff", "Escape keeps what was typed", (await p.locator("#username").count()) === 1 && (await p.inputValue("#username")) === "someone");
    const spin = await p.$eval(".lg-ring", (e) => getComputedStyle(e).animationPlayState);
    check("Returning staff", "Rings stand still behind the form", spin === "paused", `animation: ${spin}`);
    await p.goto(B + "/login", { waitUntil: "load", timeout: 120000 });
    const again = await p.waitForSelector("text=Welcome", { timeout: 8000 }).then(() => true).catch(() => false);
    check("Returning staff", "Same browser, next visit: the welcome plays again before Login", again);
    await p.close();
    const q = await b.newPage({ viewport: { width: 1366, height: 768 } });
    await q.goto(B + "/login", { waitUntil: "load", timeout: 120000 }); await q.waitForTimeout(300);
    await q.mouse.click(50, 50); await q.waitForTimeout(600);
    check("Returning staff", "First visit: a stray click does not skip the greeting", (await q.locator("#username").count()) === 0 && (await q.locator(".lg-greet").count()) === 1);
    await q.close();
  }

  // ---------- 7. slow mobile internet
  {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 300, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    const t0 = Date.now();
    await p.goto(B + "/login", { waitUntil: "domcontentloaded", timeout: 120000 });
    const firstText = await p.waitForSelector("[aria-live] span", { timeout: 60000 }).then(() => Date.now() - t0).catch(() => -1);
    await loginReady(p); const ready = Date.now() - t0;
    check("Slow internet", "Fast 3G phone (1.6 Mbps, 300 ms)", ready < 15000, `greeting shows after ${(firstText / 1000).toFixed(1)} s, Login usable after ${(ready / 1000).toFixed(1)} s (includes the 2.7 s greeting)`);
    await p.close();
  }

  await b.close();
  const fails = R.filter((r) => !r[2]);
  console.log(`\nSUMMARY: ${R.length - fails.length} passed, ${fails.length} failed`);
  fails.forEach((f) => console.log(`  FAIL [${f[0]}] ${f[1]} — ${f[3]}`));
  fs.writeFileSync(`${S}/login-alltest.json`, JSON.stringify(R));
})().catch((e) => { console.error("TEST SCRIPT ERROR:", e.message); process.exit(1); });
