// A trip as geometry: the drawn line between saved regions, the ground under
// it, and the camera track that flies it. Every number here comes from the
// elevation data or from great-circle distance between real coordinates.
import { CatmullRomCurve3, Vector3 } from "three";
import { haversine } from "@/lib/geo/distance";
import { clamp, EXAG0, ORDER, type RegionId, type World } from "@/lib/geo/world";

export { haversine };

export type RouteSample = { x: number; z: number; lon: number; lat: number; h: number; s: number };
export type Route = {
  ids: RegionId[];
  stops: { id: RegionId; name: string; lat: number; lon: number; elev: number }[];
  samples: RouteSample[];
  length: number;          // km along the drawn line
  stopS: number[];         // km along the line where each stop falls
  crow: number[];          // straight-line km from the previous stop
  high: RouteSample;       // highest ground under the line
  alt: number[];           // camera altitude per sample, scene units at EXAG0
};

/** Two or more saved regions make a route; otherwise fly every launch region. */
export function routeIds(saved: ReadonlySet<RegionId>): RegionId[] {
  return saved.size >= 2 ? ORDER.filter((id) => saved.has(id)) : ORDER.slice();
}

export function buildRoute(world: World, ids: RegionId[]): Route {
  const { X, Z, LON, LAT } = world;
  const stops = ids.map((id) => ({ id, ...world.meta.regions[id].pin }));
  const curve = new CatmullRomCurve3(stops.map((s) => new Vector3(X(s.lon), 0, Z(s.lat))), false, "centripetal");
  const length = curve.getLength();
  const n = Math.max(2, Math.ceil(length / 0.8));
  const samples: RouteSample[] = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n);
    const lon = LON(p.x), lat = LAT(p.z);
    samples.push({ x: p.x, z: p.z, lon, lat, h: Math.max(world.elevation(lon, lat), 0), s: length * i / n });
  }
  const stopS = stops.map((st) => {
    let best = 0, bd = Infinity;
    samples.forEach((q, i) => {
      const d = (q.x - X(st.lon)) ** 2 + (q.z - Z(st.lat)) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return samples[best].s;
  });
  const crow = stops.map((s, i) => (i ? haversine(stops[i - 1], s) : 0));
  let high = samples[0];
  for (const q of samples) if (q.h > high.h) high = q;

  // Ride above the highest ground just ahead, lowest near the stops, highest mid-leg.
  const raw = samples.map((q, i) => {
    let mx = 0;
    for (let j = Math.max(0, i - 10); j < Math.min(samples.length, i + 70); j++) mx = Math.max(mx, samples[j].h);
    let leg = 0;
    while (leg < stopS.length - 2 && q.s > stopS[leg + 1]) leg++;
    const a = stopS[leg], len = stopS[leg + 1] - a;
    const lf = clamp((q.s - a) / Math.max(len, 1));
    const lift = Math.pow(Math.sin(Math.PI * lf), 0.7) * clamp(len / 160, 0.35, 1);
    return mx * 0.001 * EXAG0 + 9 + 22 * lift;
  });
  // Never dip below the envelope, then glide.
  for (let pass = 0; pass < 3; pass++)
    for (let i = 1; i < raw.length - 1; i++) raw[i] = Math.max(raw[i], (raw[i - 1] + raw[i] + raw[i + 1]) / 3);
  const alt = raw.slice();
  for (let pass = 0; pass < 6; pass++)
    for (let i = 2; i < alt.length - 2; i++) alt[i] = (alt[i - 2] + alt[i - 1] + alt[i] + alt[i + 1] + alt[i + 2]) / 5;

  return { ids, stops, samples, length, stopS, crow, high, alt: alt.map((v, i) => Math.max(v, raw[i] - 3)) };
}

export function legAt(route: Route, s: number) {
  let leg = 0;
  while (leg < route.stopS.length - 2 && s > route.stopS[leg + 1]) leg++;
  return leg;
}
