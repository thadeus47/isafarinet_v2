// Render the opening frame of the live map as static posters (first paint and
// the no-WebGL fallback). Usage: node scripts/posters.mjs --url http://localhost:3000
import { chromium } from "playwright-core";
import fs from "node:fs";
const argv = process.argv.slice(2);
const url = argv[argv.indexOf("--url") + 1] || "http://localhost:3000";
fs.mkdirSync("public/terrain/posters", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--use-angle=gl", "--ignore-gpu-blocklist"] });
for (const [name, w, h, dpr] of [["country", 1600, 1000, 1], ["country-m", 390, 844, 2]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w < 860, hasTouch: w < 860 });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.classList.contains("gl-ready"), null, { timeout: 60000 });
  await page.waitForTimeout(8000);
  await page.addStyleTag({ content: ".side,.status,main,.pins,.grain,nextjs-portal{visibility:hidden!important}" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `public/terrain/posters/${name}.jpg`, type: "jpeg", quality: 82 });
  await page.close();
}
await browser.close();
console.log("posters written");
