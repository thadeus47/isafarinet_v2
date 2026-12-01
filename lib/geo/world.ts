// The Kenya terrain on the CPU: projection, heightfields and elevation lookups.
// Data is baked by scripts/terrain/build_data.py into public/terrain.

export type Box = { w: number; e: number; s: number; n: number };
export type Grid = { w: number; h: number; box: Box; d: Int16Array };
export type RegionId = "coast" | "tsavo" | "nairobi" | "mtkenya" | "naivasha" | "mara";

export type Meta = {
  bbox: Box;
  corridor: Box;
  country: { w: number; h: number; tex: [number, number] };
  corridorTex: [number, number];
  regions: Record<RegionId, {
    box: Box; grid: number; tex: number;
    pin: { name: string; lat: number; lon: number; elev: number };
    maxElev: number; minElev: number;
  }>;
  /** Extra z12 patches around places the regions miss, loaded on demand. */
  detail?: { id: string; box: Box; grid: number; tex: number }[];
};

export const ORDER: RegionId[] = ["coast", "tsavo", "nairobi", "mtkenya", "naivasha", "mara"];
export const NAME: Record<RegionId, string> = {
  coast: "The Coast", tsavo: "Tsavo", nairobi: "Nairobi", mtkenya: "Mt Kenya", naivasha: "Naivasha", mara: "Maasai Mara",
};
export const SHORT: Record<RegionId, string> = {
  coast: "Diani", tsavo: "Voi", nairobi: "Nairobi", mtkenya: "Nanyuki", naivasha: "Naivasha", mara: "Talek",
};
// Named high ground, for the trip card. Boxes are deliberately tight.
const RANGES = [
  { name: "Aberdare Range", s: -0.75, n: 0.0, w: 36.45, e: 36.95 },
  { name: "Mt Kenya", s: -0.35, n: 0.05, w: 37.1, e: 37.55 },
  { name: "Taita Hills", s: -3.55, n: -3.25, w: 38.2, e: 38.5 },
  { name: "Mau Escarpment", s: -0.9, n: -0.2, w: 35.6, e: 36.1 },
];

export const D2R = Math.PI / 180;
export const EXAG0 = 2.6;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export function coord(lat: number, lon: number) {
  return `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(2)}° E`;
}
export function elevLabel(m: number) { return m <= 5 ? "sea level" : `${fmt(m)} m`; }
export function rangeName(lat: number, lon: number) {
  const r = RANGES.find((g) => lat >= g.s && lat <= g.n && lon >= g.w && lon <= g.e);
  return r ? `near ${r.name}` : coord(lat, lon);
}

export function sampleGrid(g: Grid, lon: number, lat: number): number | null {
  const gx = (lon - g.box.w) / (g.box.e - g.box.w) * (g.w - 1);
  const gy = (g.box.n - lat) / (g.box.n - g.box.s) * (g.h - 1);
  if (gx < 0 || gy < 0 || gx > g.w - 1 || gy > g.h - 1) return null;
  const ix = Math.min(Math.floor(gx), g.w - 2), iy = Math.min(Math.floor(gy), g.h - 2);
  const fx = gx - ix, fy = gy - iy, d = g.d, w = g.w;
  const a = d[iy * w + ix], b = d[iy * w + ix + 1], c = d[(iy + 1) * w + ix], e = d[(iy + 1) * w + ix + 1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
}

export type Patch = { id: string; index: number; grid: Grid; box: Box; alpha: number };

export class World {
  readonly meta: Meta;
  readonly country: Grid;
  readonly patches = new Map<string, Patch>();
  /** Vertical exaggeration currently on screen. The scene eases it; readers sample it. */
  exag = EXAG0;
  readonly KX: number;
  readonly KZ = 110.574;
  private readonly lon0: number;
  private readonly lat0: number;

  constructor(meta: Meta, country: Grid) {
    this.meta = meta;
    this.country = country;
    this.lon0 = (meta.bbox.w + meta.bbox.e) / 2;
    this.lat0 = (meta.bbox.s + meta.bbox.n) / 2;
    this.KX = 111.32 * Math.cos(this.lat0 * D2R);
  }

  X = (lon: number) => (lon - this.lon0) * this.KX;
  Z = (lat: number) => -(lat - this.lat0) * this.KZ;
  LON = (x: number) => x / this.KX + this.lon0;
  LAT = (z: number) => -z / this.KZ + this.lat0;

  /** Patch opacity at a point, identical to the shader, so CPU heights match pixels. */
  private patchWeight(p: Patch, lon: number, lat: number) {
    const u = (lon - p.box.w) / (p.box.e - p.box.w), v = (p.box.n - lat) / (p.box.n - p.box.s);
    const e = Math.min(u, 1 - u, v, 1 - v);
    return e <= 0 ? 0 : smooth(e / 0.07) * p.alpha;
  }

  /** Metres above sea level; the open ocean reads as bathymetry. */
  elevation(lon: number, lat: number) {
    let h = sampleGrid(this.country, lon, lat);
    if (h === null) return 0;
    for (const p of this.patches.values()) {
      if (p.alpha <= 0) continue;
      const w = this.patchWeight(p, lon, lat);
      if (w > 0) { const ph = sampleGrid(p.grid, lon, lat); if (ph !== null) h = lerp(h, ph, w); }
    }
    return h;
  }

  /** Ground height in scene units at the current exaggeration. */
  groundY(lon: number, lat: number) {
    return Math.max(this.elevation(lon, lat), 0) * 0.001 * this.exag;
  }

  /** Ground size of one imagery texel at a point, in km: the sharpest plate the page can show there. */
  texelKm(lon: number, lat: number) {
    const m = this.meta, inside = (b: Box) => lon > b.w && lon < b.e && lat > b.s && lat < b.n;
    let best = inside(m.corridor) ? (m.corridor.e - m.corridor.w) * this.KX / m.corridorTex[0] : (m.bbox.e - m.bbox.w) * this.KX / m.country.tex[0];
    for (const r of [...Object.values(m.regions), ...(m.detail ?? [])]) {
      if (inside(r.box)) best = Math.min(best, (r.box.e - r.box.w) * this.KX / r.tex);
    }
    return best;
  }

  inBounds(lon: number, lat: number) {
    const b = this.meta.bbox;
    return lon >= b.w && lon <= b.e && lat >= b.s && lat <= b.n;
  }
}

export const TERRAIN = "/terrain";

export async function loadGrid(url: string, w: number, h: number, box: Box): Promise<Grid> {
  const buf = await (await fetch(url)).arrayBuffer();
  return { w, h, box, d: new Int16Array(buf) };
}

let worldPromise: Promise<World> | null = null;
/** One world per page. The DOM (trip maths) and the scene share it. */
export function loadWorld(): Promise<World> {
  if (!worldPromise) {
    worldPromise = (async () => {
      const meta: Meta = await (await fetch(`${TERRAIN}/meta.json`)).json();
      const country = await loadGrid(`${TERRAIN}/country-h.bin`, meta.country.w, meta.country.h, meta.bbox);
      return new World(meta, country);
    })();
  }
  return worldPromise;
}
