// Generate the hub layer's sample photos with kie.ai, encode them to WebP in
// public/media, and record which exist in lib/catalog/media.json.
// Usage: node scripts/media.mjs [--only dest-,tsavo-] [--list] [--force] [--jobs 4]
// Needs KIE_AI_API_KEY (env or .env) and ffmpeg. Skips files that already exist.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
const only = (arg("--only", "") || "").split(",").filter(Boolean);
const jobs = +arg("--jobs", 4);
const KIE = process.env.KIE_SCRIPT || path.join(os.homedir(), ".claude/skills/scroll-craft/scripts/kie.mjs");

const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { MEDIA, PREAMBLE } = await jiti.import(path.join(root, "lib/catalog/media.ts"));

const outDir = path.join(root, "public/media");
const rawDir = path.join(root, "scripts/media-raw");
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(rawDir, { recursive: true });

const keys = Object.keys(MEDIA).filter((k) => !only.length || only.some((p) => k.startsWith(p)));
const todo = keys.filter((k) => argv.includes("--force") || !fs.existsSync(path.join(outDir, `${k}.webp`)));
if (argv.includes("--list")) {
  for (const k of todo) console.log(`${k}  [${MEDIA[k].ar}]  ${MEDIA[k].scene}`);
  console.log(`\n${todo.length} to generate, ${keys.length - todo.length} already done.`);
  process.exit(0);
}

const run = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
  p.on("close", (c) => (c === 0 ? res() : rej(new Error(`${cmd} exited ${c}`))));
});

async function one(k) {
  const png = path.join(rawDir, `${k}.png`);
  if (!fs.existsSync(png)) await run("node", [KIE, "still", `${PREAMBLE}\n\n${MEDIA[k].scene}`, png, "--ar", MEDIA[k].ar]);
  const wide = MEDIA[k].ar === "21:9" ? 3200 : 1600;
  await run("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", `scale='min(${wide},iw)':-2`, "-c:v", "libwebp", "-quality", "80", path.join(outDir, `${k}.webp`)]);
  console.log("done", k);
}

const queue = [...todo];
const failed = [];
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  while (queue.length) {
    const k = queue.shift();
    try { await one(k); } catch (e) { failed.push(k); console.error("failed", k, e.message); }
  }
}));

const have = Object.keys(MEDIA).filter((k) => fs.existsSync(path.join(outDir, `${k}.webp`))).sort();
fs.writeFileSync(path.join(root, "lib/catalog/media.json"), JSON.stringify(have, null, 0) + "\n");
console.log(`${have.length}/${Object.keys(MEDIA).length} photos available.${failed.length ? ` Failed: ${failed.join(", ")}` : ""}`);
console.log("Look at every image in public/media before shipping, then rebuild.");
