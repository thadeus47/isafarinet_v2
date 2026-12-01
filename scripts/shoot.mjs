// Walk the landing page at fixed scroll positions and photograph each one.
// Usage: node scripts/shoot.mjs --url http://localhost:3000 --out lab/desktop [--width 1440 --height 900] [--reduced] [--hash trip=coast,naivasha,mara]
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
const url = arg("--url", "http://localhost:3000");
const out = arg("--out", "lab/shots");
const W = +arg("--width", 1440), H = +arg("--height", 900);
const reduced = argv.includes("--reduced");
const hash = arg("--hash", "");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--use-angle=gl", "--ignore-gpu-blocklist", "--enable-gpu"],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference", hasTouch: W < 860, isMobile: W < 860 });
// No native pointer lock or capture in automation.
await ctx.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {};
  Element.prototype.setPointerCapture = function () {};
});
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("requestfailed", (r) => errors.push(`failed: ${r.url()}`));

await page.goto(url + (hash ? `#${hash}` : ""), { waitUntil: "networkidle" });
await page.waitForFunction(() => document.documentElement.classList.contains("gl-ready"), null, { timeout: 60000 }).catch(() => errors.push("gl-ready never set"));
await page.waitForTimeout(6000);

const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const stops = +arg("--stops", 24);
const report = [];
for (let i = 0; i <= stops; i++) {
  const y = Math.round(total * i / stops);
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await page.waitForTimeout(reduced ? 900 : 700);
  const state = await page.evaluate(() => ({
    verify: document.querySelector(".surface")?.getAttribute("data-sc-verify-state"),
    read: document.querySelector(".status__read")?.textContent?.replace(/\s+/g, " "),
    hud: document.querySelector(".hud__leg")?.textContent,
  }));
  const file = path.join(out, `${String(i).padStart(2, "0")}.png`);
  await page.screenshot({ path: file });
  report.push({ i, y, ...state });
}
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ total, errors, report }, null, 2));
console.log(JSON.stringify({ total, errors: errors.slice(0, 20) }, null, 2));
await browser.close();
