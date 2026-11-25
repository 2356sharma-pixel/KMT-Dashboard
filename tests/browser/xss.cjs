// Attack test: plants a harmful part name / supplier in the TEST COPY (never the real data) and checks it is shown as text, never run.
// Usage: node tests/browser/xss.cjs <test dir>   (after setup.mjs, test server on :3100; run setup again afterwards)
const fs = require("fs");
const pw = require(process.cwd() + "/node_modules/playwright");
const T = process.argv[2], B = "http://localhost:3100";
const f = T + "/data/po.json", po = JSON.parse(fs.readFileSync(f, "utf8"));
const held = new Set(po.held.map((h) => h[5]));
const i = po.parts.findIndex((p) => Number(p[7]) > 0 && held.has(p[24])) >= 0 ? po.parts.findIndex((p) => Number(p[7]) > 0 && held.has(p[24])) : po.parts.findIndex((p) => Number(p[7]) > 0);
po.parts[i][0] = '<img src=x onerror="window.top.__pwned=1">EVIL PART';
po.parts[i][10] = 'x" onmouseover="window.top.__pwned=2';
fs.writeFileSync(f, JSON.stringify(po));
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.request.post(B + "/api/auth/login", { data: { username: "e2e-admin", password: "e2e-test-password-admin" } });
  const p = await ctx.newPage();
  await p.goto(B + "/po", { waitUntil: "load" });
  const fr = await (await p.waitForSelector("iframe")).contentFrame();
  await fr.waitForSelector("#tOrder tbody tr");
  await fr.fill("#q", "EVIL PART"); await p.waitForTimeout(600);
  await fr.locator("#tOrder tbody tr").first().hover().catch(() => {});
  const shown = await fr.locator("#tOrder tbody").innerText();
  const imgs = await fr.locator("#tOrder tbody img").count();
  const pwned = await p.evaluate(() => window.__pwned ?? null);
  console.log(`row text shows: ${shown.split("\n")[0].slice(0, 90)}`);
  console.log(`injected <img> elements: ${imgs}; code ran: ${pwned ?? "no"}`);
  console.log(imgs === 0 && pwned === null ? "PASS  harmful Excel text is shown as text, never run" : "FAIL");
  await b.close();
})();
