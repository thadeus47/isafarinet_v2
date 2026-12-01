"use client";
// Lite mode (PRD LITE-1): a flat OpenStreetMap with the same pins and cards as
// the 3D map. No three.js and no terrain; only the 256px raster tiles in view,
// at one zoom level, without retina doubling. The Kenya border underneath is
// what shows while tiles load or if the tile server cannot be reached. It
// places the shared markers exactly the way the 3D scene does, so ExploreMap
// does not know which one is running.
import { useEffect, useRef } from "react";
import { KENYA } from "@/lib/geo/kenya-outline";
import { setMapMode } from "@/lib/prefs";
import { runtime } from "@/lib/runtime";

// The standard OSM server allows light use with attribution (operations.osmfoundation.org/policies/tiles).
// For real traffic, point this at a tile provider or your own server.
const TILES = process.env.NEXT_PUBLIC_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const MAX_Z = 18;

// Web Mercator in zoom-0 pixels: the whole world is 256 wide, as the tiles are cut.
const X = (lon: number) => (lon + 180) / 360 * 256;
const Y = (lat: number) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
const PER_KM = 256 / 40075; // zoom-0 pixels per km at the equator, close enough across Kenya
const COUNTRY = { w: 33.9, e: 41.95, s: -4.72, n: 5.05 };
const PATH = KENYA.map((r) => "M" + r.map(([lo, la]) => `${X(lo).toFixed(4)} ${Y(la).toFixed(4)}`).join("L") + "Z").join("");

type Tile = { img: HTMLImageElement; z: number; x: number; y: number; ok: boolean };

export default function LiteMap({ reason }: { reason: string }) {
  const g = useRef<SVGGElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const view = { cx: 0, cy: 0, s: 0 };
    const tiles = new Map<string, Tile>();
    let seq = -1, goal = view, raf = 0, still = 0;

    const target = () => {
      const f = runtime.explore.focus;
      const slot = f.kind === "country" ? runtime.slots.center : runtime.slots.panel;
      const pts = f.kind === "country"
        ? [{ lon: COUNTRY.w, lat: COUNTRY.n }, { lon: COUNTRY.e, lat: COUNTRY.s }]
        : [...f.pts, { lon: f.lon, lat: f.lat }];
      const xs = pts.map((p) => X(p.lon)), ys = pts.map((p) => Y(p.lat));
      const min = (f.kind === "dest" ? 8 : f.kind === "hub" ? 30 : 0) * PER_KM;
      const w = Math.max(Math.max(...xs) - Math.min(...xs), min), h = Math.max(Math.max(...ys) - Math.min(...ys), min);
      const fill = f.kind === "country" ? 0.88 : 0.7;
      // Labels hang to the right of their pins: keep room for them, then shift the points left by half of it.
      const label = f.kind === "country" ? 0 : Math.min(150, slot.aw * 0.35);
      const s = Math.min((slot.aw * 0.92 - label) / w, slot.aw * fill / w, slot.ah * fill / h, 90 / PER_KM);
      return {
        cx: (Math.max(...xs) + Math.min(...xs)) / 2 + label / 2 / s, cy: (Math.max(...ys) + Math.min(...ys)) / 2,
        s, slot,
      };
    };

    // Fetch only the tiles for where the camera is going, at that zoom; while it flies, the ones
    // already loaded are scaled along; one that is still on screen stays until the camera lands and the new ones arrive.
    const drawTiles = (ox: number, oy: number, vw: number, vh: number, t: ReturnType<typeof target>, moving: boolean) => {
      const z = Math.max(0, Math.min(MAX_Z, Math.round(Math.log2(t.s))));
      const n = 2 ** z, size = 256 / n * t.s;
      const gx = vw / 2 + t.slot.x - t.cx * t.s, gy = vh / 2 + t.slot.y - t.cy * t.s;
      const x0 = Math.max(0, Math.floor(-gx / size)), x1 = Math.min(n - 1, Math.floor((vw - gx) / size));
      const y0 = Math.max(0, Math.floor(-gy / size)), y1 = Math.min(n - 1, Math.floor((vh - gy) / size));
      const want = new Set<string>();
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const key = `${z}/${x}/${y}`;
        want.add(key);
        if (tiles.has(key)) continue;
        const img = new Image(256, 256);
        const t: Tile = { img, z, x, y, ok: false };
        img.alt = ""; img.decoding = "async"; img.draggable = false;
        img.onload = () => { t.ok = true; img.classList.add("is-in"); still = 0; };
        img.onerror = () => { t.ok = true; img.remove(); };
        img.src = TILES.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
        layer.current?.appendChild(img);
        tiles.set(key, t);
      }
      const ready = [...want].every((k) => tiles.get(k)!.ok);
      for (const [key, t] of tiles) {
        const ts = 256 / 2 ** t.z * view.s, x = ox + t.x * ts, y = oy + t.y * ts;
        const off = x > vw || y > vh || x + ts < 0 || y + ts < 0;
        if (!want.has(key) && (off || (!moving && (t.z === z || ready)))) { t.img.remove(); tiles.delete(key); continue; }
        t.img.style.zIndex = String(MAX_Z - Math.abs(t.z - z));
        // 256px tiles scaled from their corner; the extra half pixel hides seams between neighbours.
        t.img.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${((ts + 0.5) / 256).toFixed(5)})`;
      }
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (runtime.explore.seq !== seq || !goal.s) { seq = runtime.explore.seq; goal = target(); still = 0; if (!view.s || reduce) Object.assign(view, goal); }
      const t = goal as ReturnType<typeof target>;
      // Settled: stop touching the DOM until the focus, the layout or a tile load changes something.
      const moving = Math.abs(t.cx - view.cx) * view.s > 0.3 || Math.abs(t.cy - view.cy) * view.s > 0.3 || Math.abs(t.s / view.s - 1) > 0.002;
      still = moving ? 0 : still + 1;
      if (still > 90) return;
      // Ease in log-scale so a zoom feels like the 3D fly-in rather than a slide.
      const k = 0.09;
      view.cx += (t.cx - view.cx) * k; view.cy += (t.cy - view.cy) * k;
      view.s = Math.exp(Math.log(view.s) + (Math.log(t.s) - Math.log(view.s)) * k);
      const vw = window.innerWidth, vh = window.innerHeight;
      const ox = vw / 2 + t.slot.x - view.cx * view.s, oy = vh / 2 + t.slot.y - view.cy * view.s;
      g.current?.setAttribute("transform", `translate(${ox.toFixed(1)} ${oy.toFixed(1)}) scale(${view.s.toFixed(4)})`);
      drawTiles(ox, oy, vw, vh, t, moving);
      for (const mk of runtime.markers.values()) {
        mk.x = ox + X(mk.lon) * view.s; mk.y = oy + Y(mk.lat) * view.s;
        mk.vis = mk.x > -40 && mk.x < vw + 40 && mk.y > -40 && mk.y < vh + 40;
        mk.el.style.visibility = mk.vis ? "" : "hidden";
        if (mk.vis) mk.el.style.transform = `translate3d(${mk.x.toFixed(1)}px, ${mk.y.toFixed(1)}px, 0)`;
      }
      runtime.onProject?.();
    };
    const relayout = () => { goal = target(); still = 0; };
    window.addEventListener("resize", relayout);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); window.removeEventListener("resize", relayout);
      for (const t of tiles.values()) t.img.remove();
    };
  }, []);

  return (
    <div className="lite">
      <svg className="lite__map" width="100%" height="100%" aria-hidden="true">
        <g ref={g}>
          <path className="lite__land" d={PATH} vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <div className="lite__tiles" ref={layer} aria-hidden="true" />
      <p className="lite__note">
        Lite map{reason ? `: ${reason.toLowerCase()}` : ""}. <button type="button" onClick={() => setMapMode("3d")}>Switch to 3D</button>
        <span className="lite__credit">
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors
        </span>
      </p>
    </div>
  );
}
