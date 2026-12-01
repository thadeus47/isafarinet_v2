// Fly the explore map to a set of places, then time frames and photograph the arrival.
// Usage: node scripts/map-perf.mjs --url http://localhost:3000 --out lab/map-perf [--width 1440 --height 900]
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
const url = arg("--url", "http://localhost:3000");
const out = arg("--out", "lab/map-perf");
const W = +arg("--width", 1440), H = +arg("--height", 900);
const STOPS = (arg("--stops", "") || [
  "", "coast", "coast/wasini-island", "lamu", "lamu/lamu-old-town", "watamu/mida-creek", "malindi/marafa",
  "kilifi/bofa-beach", "tsavo", "tsavo/tsavo-west", "tsavo/lake-chala", "mtkenya", "mtkenya/ol-pejeta", "mara/talek",
].join(",")).split(",");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--use-angle=gl", "--ignore-gpu-blocklist", "--enable-gpu"],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {};
  Element.prototype.setPointerCapture = function () {};
  localStorage.setItem("sf:prefs", JSON.stringify({ map: "3d" }));
  // Frame and forced-layout timing, read back per stop.
  window.__perf = { frames: [], reset() { this.frames = []; } };
  let last = performance.now();
  const tick = (t) => { window.__perf.frames.push(t - last); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Performance.enable");
const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("requestfailed", (r) => errors.push(`failed: ${r.url()}`));
await page.goto(`${url}/explore`, { waitUntil: "networkidle" });
await page.waitForFunction(() => document.documentElement.classList.contains("gl-ready"), null, { timeout: 90000 }).catch(() => errors.push("gl-ready never set"));
await page.waitForTimeout(4000);
console.log("GL:", await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); const d = g?.getExtension("WEBGL_debug_renderer_info"); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : "?"; }));

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
const rows = [];
for (const [i, stop] of STOPS.entries()) {
  // Client-side navigation keeps the scene alive, the way a visitor moves.
  await page.evaluate((href) => { window.__perf.reset(); window.next?.router?.push(href); }, `/explore${stop ? "/" + stop : ""}`);
  await page.waitForTimeout(3200);           // the flight
  const fly = await page.evaluate(() => window.__perf.frames.slice(2));
  await page.evaluate(() => window.__perf.reset());
  const m0 = await metrics();
  await page.waitForTimeout(2500);           // settled on the place
  const m1 = await metrics();
  const rest = await page.evaluate(() => window.__perf.frames.slice(1));
  const nf = Math.max(rest.length, 1);
  const name = `${String(i).padStart(2, "0")}-${(stop || "kenya").replace("/", "_")}`;
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  rows.push({ stop: stop || "kenya", flyP50: pct(fly, 0.5), flyP95: pct(fly, 0.95), flyMax: Math.max(...fly), rest95: pct(rest, 0.95), long: fly.filter((f) => f > 50).length,
    layoutsPerFrame: (m1.LayoutCount - m0.LayoutCount) / nf, layoutMsPerFrame: (m1.LayoutDuration - m0.LayoutDuration) * 1000 / nf,
    styleMsPerFrame: (m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000 / nf, scriptMsPerFrame: (m1.ScriptDuration - m0.ScriptDuration) * 1000 / nf });
}
console.table(rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(1) : v]))));
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ rows, errors }, null, 2));
if (errors.length) console.log(errors.join("\n"));
await browser.close();
