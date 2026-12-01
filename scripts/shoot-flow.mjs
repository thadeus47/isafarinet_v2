// Walk the hub-to-booking flow and photograph each step.
// Usage: node scripts/shoot-flow.mjs --url http://localhost:3100 --out lab/flow [--width 390 --height 844] [--reduced]
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
const url = arg("--url", "http://localhost:3100");
const out = arg("--out", "lab/flow");
const W = +arg("--width", 1440), H = +arg("--height", 900);
const phone = W < 860;
const reduced = argv.includes("--reduced");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--use-angle=gl", "--ignore-gpu-blocklist", "--enable-gpu"],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference", hasTouch: phone, isMobile: phone });
await ctx.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {};
  Element.prototype.setPointerCapture = function () {};
});
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("requestfailed", (r) => { if (!r.url().includes("_rsc")) errors.push(`failed: ${r.url()}`); });

let n = 0;
const shot = async (name, full = false) => {
  const f = path.join(out, `${String(++n).padStart(2, "0")}-${name}.png`);
  await page.screenshot({ path: f, fullPage: full });
  console.log("shot", f);
};
const glReady = () => page.waitForFunction(() => document.documentElement.classList.contains("gl-ready"), null, { timeout: 60000 }).catch(() => errors.push("gl-ready never set"));

// 1 · Kenya
await page.goto(`${url}/explore`, { waitUntil: "networkidle" });
await glReady();
await page.waitForTimeout(3500);
await shot("country");

// 2 · Hub: hover on desktop (the shortcut), tap on phone (the path).
const voi = page.locator(".xmark--hub", { hasText: "Voi" });
if (phone) await voi.tap(); else await voi.hover();
await page.waitForURL("**/explore/tsavo", { timeout: 8000 }).catch(() => errors.push("hub navigation did not happen"));
await page.waitForTimeout(1300);
await shot("hub-midflight");
await page.waitForTimeout(2600);
await shot("hub");

// 3 · Destination
const target = phone ? page.locator(".destlist a", { hasText: "Lugard Falls" }) : page.locator(".xcard", { hasText: "Lugard Falls" });
await target.click();
await page.waitForURL("**/explore/tsavo/lugard-falls", { timeout: 8000 }).catch(() => errors.push("destination navigation did not happen"));
await page.waitForTimeout(3600);
await shot("destination");
if (!phone) {
  await page.locator(".lrow").nth(1).hover();
  await page.waitForTimeout(400);
  await shot("destination-hover-row");
}

// 4 · Detail
const first = await page.locator(".lrow").first().getAttribute("href");
await page.goto(url + first, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await shot("listing-top");
await shot("listing-full", true);
// The gallery exists only once a listing has photos; until then the satellite hero stands in.
if (await page.locator(".gallery__cell").count()) {
  await page.locator(".gallery__cell").first().click();
  await page.waitForTimeout(400);
  await shot("lightbox");
  await page.keyboard.press("Escape");
}

// Pick the first open day and request.
await page.locator("#availability").scrollIntoViewIfNeeded();
await page.locator(".cal__day:not(:disabled)").nth(3).click();
await page.waitForTimeout(200);
await page.locator("#availability").screenshot({ path: path.join(out, `${String(++n).padStart(2, "0")}-availability.png`) });
const href = await page.locator("#availability a.btn--primary", { hasText: "Request to book" }).getAttribute("href").catch(() => null);
if (!href) errors.push("no request link after picking a date");

// 5 · Checkout
await page.goto(url + href, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await shot("checkout", true);
await page.fill("input[name=name]", "Test Guest");
await page.fill("input[name=email]", "guest@example.com");
await page.fill("input[name=phone]", "0710000000");
await page.locator("button[type=submit]").click();
await page.waitForTimeout(2500);
await shot("checkout-submitted", true);

console.log(JSON.stringify({ errors }, null, 2));
await browser.close();
