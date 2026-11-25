// Small load tester (node tests/browser/load.mjs): N concurrent "users" loop requests for D seconds; reports throughput, latency percentiles, status codes, errors.
const BASE = process.env.BASE || "http://localhost:3100";
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];
async function run(name, conc, secs, oneVisit) {
  const lat = [], codes = {}, errs = {};
  const end = Date.now() + secs * 1000;
  let visits = 0;
  await Promise.all(Array.from({ length: conc }, async () => {
    while (Date.now() < end) {
      const t = performance.now();
      try { const c = await oneVisit(); codes[c] = (codes[c] || 0) + 1; lat.push(performance.now() - t); visits++; }
      catch (e) { const k = e.cause?.code || e.message; errs[k] = (errs[k] || 0) + 1; }
    }
  }));
  lat.sort((a, b) => a - b);
  console.log(`${name.padEnd(44)} users ${String(conc).padStart(3)} | ${(visits / secs).toFixed(0).padStart(5)}/s | p50 ${pct(lat, 50).toFixed(0).padStart(4)} ms  p95 ${pct(lat, 95).toFixed(0).padStart(5)} ms  p99 ${pct(lat, 99).toFixed(0).padStart(5)} ms  max ${lat.at(-1).toFixed(0).padStart(5)} ms | ${JSON.stringify(codes)}${Object.keys(errs).length ? " | ERRORS " + JSON.stringify(errs) : ""}`);
}
const get = (path, opt = {}) => async () => { const r = await fetch(BASE + path, { redirect: "manual", ...opt }); await r.arrayBuffer(); return r.status; };

// the files a browser loads for the login page
const html = await (await fetch(BASE + "/login")).text();
const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]))];
console.log(`login page: ${(html.length / 1024).toFixed(0)} KB HTML + ${assets.length} script/style files`);
const fullVisit = async () => { let c = 0; const r = await fetch(BASE + "/login"); await r.arrayBuffer(); c = r.status; await Promise.all(assets.map(async (a) => { const x = await fetch(BASE + a); await x.arrayBuffer(); if (x.status !== 200) c = x.status; })); return c; };

for (const n of [10, 50, 100, 200]) await run("1. Login page (HTML)", n, 15, get("/login"));
await run("2. Full login visit (HTML + all files)", 50, 15, fullVisit);
await run("3. Protected page, signed out -> login", 100, 15, get("/po"));
await run("4. Data API without sign-in -> refused", 100, 15, get("/api/po"));
