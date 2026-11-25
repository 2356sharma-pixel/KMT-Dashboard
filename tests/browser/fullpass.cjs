// Full testing pass: every page signed in, desktop/phone, light/dark, roles, updates, cross-checks.
// Runs against the isolated test copy (see docs/TEST_PLAN.md): node tests/browser/fullpass.cjs <test dir>
const fs = require("fs");
const path = require("path");
const pw = require(process.cwd() + "/node_modules/playwright");
const T = path.resolve(process.argv[2] || require("os").tmpdir() + "/kmt-e2e");
const S = T + "/shots";
fs.mkdirSync(S, { recursive: true });
const B = process.env.BASE || "http://localhost:3100";
const R = [];
const check = (area, name, ok, detail = "") => { R.push([area, name, !!ok, detail]); console.log(`${ok ? "PASS" : "FAIL"}  [${area}] ${name}${detail ? "  — " + detail : ""}`); };
const ADMIN = ["e2e-admin", "e2e-test-password-admin"], VIEWER = ["e2e-viewer", "e2e-test-password-viewer"];

async function session(b, [u, p], opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const r = await ctx.request.post(B + "/api/auth/login", { data: { username: u, password: p } });
  if (!r.ok()) throw new Error("sign-in failed for " + u + ": " + r.status());
  return ctx;
}
function watch(p) {
  const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message.slice(0, 140)));
  p.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text().slice(0, 140)));
  p.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("favicon")) errs.push(`HTTP ${r.status()} ${r.url().replace(B, "")}`); });
  return errs;
}
const frameOf = async (p) => { const h = await p.waitForSelector("iframe", { timeout: 30000 }); return h.contentFrame(); };
const noSideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

// what "loaded with content" means on each page
const PAGES = {
  "/": async (p) => { await p.waitForSelector("section[aria-label=Dashboards] a", { timeout: 60000 }); return `${await p.locator("section[aria-label=Dashboards] a").count()} cards`; },
  "/part-life": async (p) => { await p.waitForSelector("#parts tbody tr button", { timeout: 60000 }); return `${await p.locator("#parts tbody tr").count()} parts listed`; },
  "/ancillary": async (p) => { const f = await frameOf(p); await f.waitForSelector(".ov", { timeout: 60000 }); return "scorecard loaded"; },
  "/part-awaiting": async (p) => { const f = await frameOf(p); await f.waitForSelector("#strip div", { timeout: 60000 }); return `${await f.locator("#hnbody tr").count()} on hold now`; },
  "/po": async (p) => { const f = await frameOf(p); await f.waitForSelector("#kpis .kpi", { timeout: 60000 }); return `${await f.locator("#kpis .kpi").count()} KPI cards`; },
  "/supervisor": async (p) => { const f = await frameOf(p); await f.waitForSelector(".kpis .kpi", { timeout: 60000 }); return `${await f.locator(".kpis .kpi").count()} KPI cards`; },
  "/update": async (p) => { await p.waitForSelector("section[aria-label='PO Dashboard']", { timeout: 60000 }); return `${await p.locator("main section[aria-label]").count()} sections`; },
};

(async () => {
  const b = await pw.chromium.launch();

  // ---------- 1. every page × desktop/phone × light/dark (admin)
  for (const [vname, vp] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    for (const theme of ["light", "dark"]) {
      const ctx = await session(b, ADMIN, { viewport: vp });
      await ctx.addInitScript((t) => { try { localStorage.setItem("supDashTheme", t); } catch {} }, theme);
      for (const [path, ready] of Object.entries(PAGES)) {
        const p = await ctx.newPage(); const errs = watch(p);
        try {
          await p.goto(B + path, { waitUntil: "load", timeout: 120000 });
          const what = await ready(p); await p.waitForTimeout(400);
          const side = await noSideScroll(p);
          const t = await p.evaluate(() => document.documentElement.dataset.theme || "");
          await p.screenshot({ path: `${S}/fp-${path === "/" ? "home" : path.slice(1)}-${vname}-${theme}.png` });
          check("Pages", `${path} ${vname} ${theme}`, errs.length === 0 && side, `${what}${side ? "" : ", SIDEWAYS SCROLL"}${t && t !== theme ? `, theme=${t}` : ""}${errs.length ? " | " + errs.slice(0, 3).join(" ; ") : ""}`);
        } catch (e) { check("Pages", `${path} ${vname} ${theme}`, false, e.message.slice(0, 160) + (errs.length ? " | " + errs.slice(0, 2).join(" ; ") : "")); }
        await p.close();
      }
      await ctx.close();
    }
  }

  // ---------- 2. inside the dashboards (admin, desktop)
  const ctx = await session(b, ADMIN);
  {
    const p = await ctx.newPage(); const errs = watch(p);
    await p.goto(B + "/ancillary", { waitUntil: "load" }); const f = await frameOf(p); await f.waitForSelector(".ov");
    const tabs = await f.$$eval("#tabs button", (bs) => bs.map((x) => x.dataset.t));
    const bad = [];
    for (const t of tabs) { await f.locator(`#tabs button[data-t="${t}"]`).click(); await p.waitForTimeout(350); const n = await f.locator("#views section, #views .card, #views .grid").count(); if (!n) bad.push(t); }
    check("Inside", `Ancillary: all ${tabs.length} tabs open`, !bad.length && !errs.length, `${bad.length ? "empty: " + bad.join(",") : "all have content"}${errs.length ? " | " + errs.slice(0, 2).join(" ; ") : ""}`);
    await p.close();
  }
  {
    const p = await ctx.newPage(); const errs = watch(p);
    await p.goto(B + "/part-life", { waitUntil: "load" }); await p.waitForSelector("#parts tbody tr button");
    await p.locator("#parts tbody tr button").first().click(); await p.waitForSelector("#overview", { timeout: 60000 });
    const cards = await p.locator("#overview > *").count();
    const xl = await ctx.request.get(B + "/api/part-life/0/excel");
    check("Inside", "Part Life: pick a part, details + Excel download", cards >= 5 && xl.ok() && (xl.headers()["content-type"] || "").includes("spreadsheet") && !errs.length, `${cards} cards, Excel ${xl.status()} ${(await xl.body()).length} bytes${errs.length ? " | " + errs[0] : ""}`);
    await p.close();
  }
  {
    const p = await ctx.newPage(); const errs = watch(p);
    await p.goto(B + "/po", { waitUntil: "load" }); const f = await frameOf(p); await f.waitForSelector("#tOrder tbody .pn");
    await f.locator("#tOrder tbody .pn").first().click(); await f.waitForSelector("#modal.on");
    const led = await f.locator("#mLed tbody tr").count();
    await f.locator(".band[data-b=CRITICAL]").click({ force: true }).catch(() => {});
    check("Inside", "PO: part pop-up with ledger", led > 0 && !errs.length, `${led} ledger rows${errs.length ? " | " + errs[0] : ""}`);
    await p.close();
  }

  {
    const p = await ctx.newPage(); const errs = watch(p);
    await p.goto(B + "/part-awaiting", { waitUntil: "load" }); const f = await frameOf(p); await f.waitForSelector("#strip div");
    const cards = await f.locator("#strip > div").count(), bands = await f.locator("#band .row").count();
    const before = await f.locator("#tbody tr").count();
    if (bands) { await f.locator("#band .row").first().click(); await p.waitForTimeout(300); }
    const tag = await f.locator("#active .tag", { hasText: "Consumption" }).count();
    check("Inside", "Vehicle Hold: 7 cards, consumption bands filter the page", cards === 7 && bands > 0 && tag === 1 && !errs.length, `${cards} cards, ${bands} bands, ${before} table rows before filter${errs.length ? " | " + errs[0] : ""}`);
    await p.close();
  }
  {
    const p = await ctx.newPage(); const errs = watch(p);
    await p.goto(B + "/po", { waitUntil: "load" }); const f = await frameOf(p); await f.waitForSelector("#tOrder tbody tr");
    const p1 = await f.locator("#pend-c").isHidden();
    await f.locator(".nav [data-go='2']").click(); await p.waitForTimeout(300);
    const p2 = (await f.locator("#pend-c").isVisible()) && (await f.locator("#order-c").isHidden());
    check("Inside", "PO: two pages switch from the nav bar", p1 && p2 && !errs.length, `${p1 ? "page 1 hides pending" : "pending shown on page 1"}, ${p2 ? "page 2 ok" : "page 2 wrong"}`);
    await p.close();
  }

  // ---------- 3. Home numbers equal each dashboard's own
  {
    const p = await ctx.newPage();
    await p.goto(B + "/", { waitUntil: "load" }); await p.waitForSelector("section[aria-label=Dashboards] a");
    const home = await p.locator("section[aria-label='Headline figures']").innerText();
    const card = async (title) => (await p.locator("section[aria-label=Dashboards] a", { hasText: title }).first().innerText()).replace(/\n+/g, " ");
    const holdCard = await card("Vehicle Hold for Parts"), supCard = await card("Supervisor Performance"), ancCard = await card("Ancillary Vendors");
    const po = JSON.parse(fs.readFileSync(`${T}/data/po.json`, "utf8")); const hold = JSON.parse(fs.readFileSync(`${T}/data/part-awaiting.json`, "utf8"));
    const anc = JSON.parse(fs.readFileSync(`${T}/data/ancillary.json`, "utf8"));
    const toOrder = po.parts.filter((x) => x[7] > 0).length, crit = po.parts.filter((x) => x[2] === "CRITICAL").length, held = new Set(po.held.map((h) => h[0])).size;
    const q = (n) => n.toLocaleString("en-IN");
    check("Cross-check", "Home PO figures = PO data", home.includes(q(toOrder)) && home.includes(q(crit)) && home.includes(String(held)), `to order ${toOrder}, critical ${crit}, on hold ${held}`);
    // the wide Vehicle Hold card shows the last 30 days to the latest hold
    const last = hold.rows.map((r) => r.d).sort().pop(); const from = new Date(Date.parse(last) - 30 * 864e5).toISOString().slice(0, 10);
    const win = hold.rows.filter((r) => r.d > from && r.d <= last);
    check("Cross-check", "Home Vehicle Hold 30-day tiles = its data", holdCard.includes(`Vehicles held ${q(new Set(win.map((r) => r.v)).size)}`) && holdCard.includes(`Total parts awaited ${q(win.length)}`), `${new Set(win.map((r) => r.v)).size} vehicles, ${win.length} lines to ${last}`);
    const ancJobs = anc.recs.filter((r) => r.vendor !== "UNMAPPED").length;
    check("Cross-check", "Home Ancillary card = its data", ancCard.includes(q(ancJobs)), `${ancJobs} jobs`);
    // supervisor page's own KPI vs Home
    const sp = await ctx.newPage(); await sp.goto(B + "/supervisor", { waitUntil: "load" }); const sf = await frameOf(sp); await sf.waitForSelector(".kpis .kpi");
    const supJobs = (await sf.locator(".kpis .kpi").first().innerText()).match(/\d[\d,]*/)?.[0];
    check("Cross-check", "Home Supervisor jobsheets = Supervisor page", !!supJobs && supCard.replace(/,/g, "").includes(supJobs.replace(/,/g, "")), `page shows ${supJobs}`);
    await sp.close(); await p.close();
  }

  // ---------- 4. admin: upload + update + history (test copy only)
  {
    const p = await ctx.newPage(); const errs = watch(p);
    await p.goto(B + "/update", { waitUntil: "load" }); await p.waitForSelector("section[aria-label='Vehicle Hold for Parts']");
    const sec = p.locator("section[aria-label='Vehicle Hold for Parts']");
    const wb = fs.readdirSync(`${T}/folders/Vehicle Hold For Parts`).find((x) => /\.xlsx$/i.test(x));
    const [chooser] = await Promise.all([p.waitForEvent("filechooser"), sec.getByRole("button", { name: `Replace ${wb}` }).click()]);
    fs.copyFileSync(`${T}/folders/Vehicle Hold For Parts/${wb}`, `${S}/upload-copy.xlsx`); // a separate copy, as a real upload would be
    await chooser.setFiles(`${S}/upload-copy.xlsx`);
    await sec.getByText(/Saved .*Update dashboard/).waitFor({ timeout: 30000 });
    const backup = fs.existsSync(`${T}/folders/Vehicle Hold For Parts/_old`) && fs.readdirSync(`${T}/folders/Vehicle Hold For Parts/_old`).length > 0;
    check("Update data", "Admin replaces a file (old one backed up)", backup && !errs.length, backup ? "backup in _old" : "no backup");
    await sec.getByRole("button", { name: /Update dashboard/ }).click();
    // wait for this run to start first: the server may still show an earlier run's result
    await p.getByText("Updating Vehicle Hold for Parts").waitFor({ timeout: 30000 });
    await p.getByText(/Vehicle Hold for Parts updated|update failed/).waitFor({ timeout: 120000 });
    const okText = await p.getByText("Vehicle Hold for Parts updated").count();
    const hist = await p.locator("section[aria-label='Update history'] tbody tr").count();
    check("Update data", "Update dashboard runs and is logged", okText > 0 && hist >= 2, `history rows: ${hist}`);
    const bad = await ctx.request.post(B + "/api/update/part-awaiting/upload", { multipart: { file: { name: "evil.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("not excel") } } });
    check("Update data", "Fake Excel refused", bad.status() === 400, `${bad.status()} ${(await bad.text()).slice(0, 60)}`);
    const cross = await ctx.request.post(B + "/api/update/po/run", { headers: { origin: "https://evil.example" } });
    check("Update data", "Request from another site refused", cross.status() === 403, String(cross.status()));
    await p.close();
  }

  // ---------- 5. viewer
  {
    const v = await session(b, VIEWER); const p = await v.newPage();
    await p.goto(B + "/", { waitUntil: "load" }); await p.waitForSelector("section[aria-label=Dashboards] a");
    const upd = await p.locator("a[href='/update']").count();
    check("Roles", "Viewer: no Update data card on Home", upd === 0);
    const api = await v.request.get(B + "/api/update"); const up = await v.request.post(B + "/api/update/po/run");
    check("Roles", "Viewer: update API refused", api.status() === 403 && up.status() === 403, `${api.status()} / ${up.status()}`);
    await p.goto(B + "/update", { waitUntil: "load" }); await p.waitForTimeout(1500);
    check("Roles", "Viewer: Update page shows 'only an admin'", (await p.locator("body").innerText()).includes("Only an admin"));
    const dash = await v.request.get(B + "/api/po");
    check("Roles", "Viewer: can read dashboards", dash.ok(), String(dash.status()));
    const xl = await v.request.get(B + "/api/part-life/0/excel");
    check("Roles", "Viewer: Part Life Excel download refused", xl.status() === 403, String(xl.status()));
    await v.close();
  }

  // ---------- 6. log out
  {
    const p = await ctx.newPage(); await p.goto(B + "/po", { waitUntil: "load" });
    await p.getByRole("button", { name: /Log out/ }).click(); await p.waitForURL("**/login**", { timeout: 30000 });
    const after = await ctx.request.get(B + "/api/po", { maxRedirects: 0 });
    check("Sign-in", "Log out ends the session", after.status() === 401, `API after logout: ${after.status()}`);
    await p.close();
  }
  await ctx.close(); await b.close();
  const fails = R.filter((r) => !r[2]);
  console.log(`\nSUMMARY: ${R.length - fails.length} passed, ${fails.length} failed`);
  fails.forEach((f) => console.log(`  FAIL [${f[0]}] ${f[1]} — ${f[3]}`));
})().catch((e) => { console.error("TEST SCRIPT ERROR:", e.message); process.exit(1); });
