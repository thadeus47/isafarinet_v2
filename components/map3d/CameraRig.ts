// Where the camera is, as a function of where the reader is. GSAP's
// ScrollTrigger publishes the act ranges into `runtime`; this turns the
// current scroll position into a camera pose every frame.
import gsap from "gsap";
import * as THREE from "three";
import { clamp, D2R, EXAG0, lerp, ORDER, type RegionId, type World } from "@/lib/geo/world";
import { runtime, type Focus, type Phase } from "@/lib/runtime";

const ease3 = gsap.parseEase("power3.inOut");
// GSAP eases extrapolate outside 0..1; the camera must never overshoot.
const inOut = (t: number) => ease3(clamp(t));
const MAX_MAG = 2.5;
const settle = (t: number) => gsap.parseEase("sine.inOut")(clamp((clamp(t) - 0.22) / 0.56));

export type View = {
  lon: number; lat: number; dist: number; pitch: number; head: number;
  slot?: "panel" | "rail" | "center"; sx?: number; sy?: number;
  out: number; border: number; cloud: number;
};
export type Pose = {
  pos: THREE.Vector3; tgt: THREE.Vector3; fogN: number; fogF: number;
  cloud: number; out: number; border: number; sx: number; sy: number;
};

// What each region card frames: the reader looks at it from where the light is good.
export const FRAME: Record<RegionId, Pick<View, "lon" | "lat" | "dist" | "pitch" | "head">> = {
  coast:    { lon: 39.60, lat: -4.20, dist: 64, pitch: 31, head: 62 },
  tsavo:    { lon: 38.44, lat: -3.36, dist: 72, pitch: 27, head: 292 },
  nairobi:  { lon: 36.83, lat: -1.35, dist: 50, pitch: 33, head: 338 },
  mtkenya:  { lon: 37.22, lat: -0.12, dist: 60, pitch: 23, head: 112 },
  naivasha: { lon: 36.38, lat: -0.83, dist: 54, pitch: 25, head: 332 },
  mara:     { lon: 35.10, lat: -1.46, dist: 64, pitch: 26, head: 292 },
};

export class CameraRig {
  views: Record<string, View> = {};
  private ex = { seq: -1, t0: 0, dur: 1.8, arc: 0, from: null as View | null, cur: null as View | null };
  constructor(private world: World, private camera: THREE.PerspectiveCamera) {}

  private slotOf(v: View) {
    return v.slot ? runtime.slots[v.slot] : { x: v.sx ?? 0, y: v.sy ?? 0, aw: 1, ah: 1 };
  }

  /** Rebuild framing after a resize. */
  layout(vw: number, vh: number, phone: boolean) {
    const t = Math.tan(this.camera.fov / 2 * D2R);
    const p = runtime.slots.panel;
    // Fit the whole country into the free area beside the panel.
    const dH = 1120 / (2 * t) * (vh / Math.max(p.ah * 0.9, 1));
    const dW = 1000 / (2 * t * (vw / vh)) * (vw / Math.max(p.aw * 0.9, 1));
    const cd = Math.max(dH, dW);
    this.views = {
      country: { lon: 37.95, lat: 0.15, dist: cd, pitch: 72, head: 0, slot: "panel", out: 1, border: 1, cloud: 0.12 },
      countryEnd: { lon: 37.7, lat: -0.6, dist: cd * 0.82, pitch: 60, head: -6, slot: "panel", out: 1, border: 1, cloud: 0.15 },
      oblique: { lon: 37.15, lat: -2.75, dist: 430, pitch: 21, head: 333, slot: phone ? "panel" : "rail", out: 0.6, border: 0.6, cloud: 0.6 },
      high: { lon: 37.35, lat: -1.75, dist: phone ? 980 : 760, pitch: 62, head: 4, slot: "center", out: 1, border: 0.8, cloud: 0.18 },
    };
    for (const id of ORDER) this.views[id] = { ...FRAME[id], slot: "rail", out: 0.75, border: 0.25, cloud: 0.22 };
  }

  endView(vw: number, vh: number): View {
    const route = runtime.route;
    if (!route) return this.views.high;
    let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
    for (const q of route.stops) { w = Math.min(w, q.lon); e = Math.max(e, q.lon); s = Math.min(s, q.lat); n = Math.max(n, q.lat); }
    const ext = Math.max((e - w) * this.world.KX, (n - s) * this.world.KZ, 120);
    const p = runtime.slots.panel;
    const t = Math.tan(this.camera.fov / 2 * D2R);
    const dist = Math.max(ext * 1.25 / (2 * t) * (vh / Math.max(p.ah, 1)), ext * 1.25 / (2 * t * (vw / vh)) * (vw / Math.max(p.aw, 1)));
    // Steep enough that the camera never looks past the southern edge of the data.
    return { lon: (w + e) / 2, lat: (s + n) / 2, dist, pitch: 66, head: 0, slot: "panel", out: 1, border: 0.7, cloud: 0.15 };
  }

  lerpView(a: View, b: View, t: number, arc = 0): View {
    const dh = ((b.head - a.head + 540) % 360) - 180;
    const gd = Math.hypot((b.lon - a.lon) * this.world.KX, (b.lat - a.lat) * this.world.KZ);
    const sa = this.slotOf(a), sb = this.slotOf(b);
    return {
      lon: lerp(a.lon, b.lon, t), lat: lerp(a.lat, b.lat, t),
      dist: lerp(a.dist, b.dist, t) + arc * Math.sin(Math.PI * t) * gd,
      pitch: lerp(a.pitch, b.pitch, t) + arc * Math.sin(Math.PI * t) * 22,
      head: a.head + dh * t,
      sx: lerp(sa.x, sb.x, t), sy: lerp(sa.y, sb.y, t),
      out: lerp(a.out, b.out, t), border: lerp(a.border, b.border, t), cloud: lerp(a.cloud, b.cloud, t),
    };
  }

  poseFromView(v: View): Pose {
    const s = this.slotOf(v);
    const { X, Z } = this.world;
    const tx = X(v.lon), tz = Z(v.lat), ty = this.world.groundY(v.lon, v.lat);
    const p = clamp(v.pitch, 5, 89.5) * D2R, h = v.head * D2R;
    const fx = Math.sin(h), fz = -Math.cos(h);
    const pos = new THREE.Vector3(tx - fx * v.dist * Math.cos(p), ty + v.dist * Math.sin(p), tz - fz * v.dist * Math.cos(p));
    const pn = clamp((v.pitch - 18) / 52);
    return {
      pos, tgt: new THREE.Vector3(tx, ty, tz),
      fogN: v.dist * lerp(0.85, 1.8, pn), fogF: v.dist * lerp(2.0, 4.6, pn),
      cloud: v.cloud, out: v.out, border: v.border, sx: s.x, sy: s.y,
    };
  }

  static lerpPose(a: Pose, b: Pose, t: number): Pose {
    return {
      pos: a.pos.clone().lerp(b.pos, t), tgt: a.tgt.clone().lerp(b.tgt, t),
      fogN: lerp(a.fogN, b.fogN, t), fogF: lerp(a.fogF, b.fogF, t), cloud: lerp(a.cloud, b.cloud, t),
      out: lerp(a.out, b.out, t), border: lerp(a.border, b.border, t), sx: lerp(a.sx, b.sx, t), sy: lerp(a.sy, b.sy, t),
    };
  }

  /** On the route, low, looking a few dozen kilometres ahead. */
  flightPose(u: number): Pose {
    const route = runtime.route!;
    const { LON, LAT } = this.world;
    const S = route.samples, n = S.length - 1;
    const f = clamp(u) * n, i = Math.min(Math.floor(f), n - 1), k = f - i;
    const x = lerp(S[i].x, S[i + 1].x, k), z = lerp(S[i].z, S[i + 1].z, k);
    const a = lerp(route.alt[i], route.alt[i + 1], k) * (this.world.exag / EXAG0);
    const ahead = Math.min(n, f + 95 / (route.length / n));
    const j = Math.min(Math.floor(ahead), n - 1), kj = ahead - j;
    let ax = lerp(S[j].x, S[j + 1].x, kj), az = lerp(S[j].z, S[j + 1].z, kj);
    if (ahead >= n - 0.001) {
      // Nothing left ahead: keep looking the way we were going.
      const dx = S[n].x - S[n - 6].x, dz = S[n].z - S[n - 6].z, l = Math.hypot(dx, dz) || 1;
      ax = S[n].x + dx / l * 95; az = S[n].z + dz / l * 95;
    }
    const ay = this.world.groundY(LON(ax), LAT(az));
    const pos = new THREE.Vector3(x, Math.max(a, this.world.groundY(LON(x), LAT(z)) + 2.5), z);
    const c = runtime.slots.center;
    return { pos, tgt: new THREE.Vector3(ax, Math.min(ay, pos.y - 6), az), fogN: 100, fogF: 430, cloud: 0.75, out: 0.85, border: 0.2, sx: c.x, sy: c.y * 0.4 };
  }

  private focusIndex(vw: number) {
    const cards = runtime.railCards;
    if (cards.length < 2) return 0;
    const fx = vw / 2 + runtime.slots.rail.x;
    const c = cards.map((el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
    if (fx <= c[0]) return -clamp((c[0] - fx) / Math.max(c[1] - c[0], 1), 0, 1);
    for (let i = 0; i < c.length - 1; i++) if (fx <= c[i + 1]) return i + (fx - c[i]) / Math.max(c[i + 1] - c[i], 1);
    return c.length - 1;
  }

  /** The continuous camera: every scroll position is a pose. */
  target(time: number, vw: number, vh: number, reduce: boolean): Pose {
    const y = window.scrollY;
    const R = runtime.ranges, V = this.views;
    const sway = reduce ? 0 : Math.sin(time * 0.06) * 2.2;
    const set = (p: Phase) => { runtime.phase = p; };

    if (y <= R.arriveEnd) {
      set("arrive");
      const v = this.lerpView(V.country, V.countryEnd, inOut(clamp(y / Math.max(R.arriveEnd, 1))) * 0.35);
      v.head += sway;
      return this.poseFromView(v);
    }
    if (y <= R.regionsStart) {
      set("why");
      const t = clamp((y - R.arriveEnd) / Math.max(R.regionsStart - R.arriveEnd, 1));
      return this.poseFromView(this.lerpView(this.lerpView(V.country, V.countryEnd, 0.35), V.oblique, inOut(t)));
    }
    if (y <= R.regionsEnd) {
      set("regions");
      const f = (runtime.focus = this.focusIndex(vw));
      if (f < 0) return this.poseFromView(this.lerpView(V.oblique, V[ORDER[0]], inOut(f + 1)));
      const i = Math.min(Math.floor(f), ORDER.length - 1);
      if (i >= ORDER.length - 1) return this.poseFromView(V[ORDER[ORDER.length - 1]]);
      return this.poseFromView(this.lerpView(V[ORDER[i]], V[ORDER[i + 1]], settle(f - i), 0.55));
    }
    if (y <= R.flyStart) {
      set("pause");
      const t = clamp((y - R.regionsEnd) / Math.max(R.flyStart - R.regionsEnd, 1));
      const hv = { ...V.high, head: V.high.head + sway * 0.6 };
      // Arrive by halfway, then hold: the stillness before the flight is authored.
      return this.poseFromView(this.lerpView(V.mara, hv, inOut(t / 0.55), 0.15));
    }
    const ev = this.endView(vw, vh);
    if (y <= R.flyEnd && runtime.route) {
      set("fly");
      const p = clamp((y - R.flyStart) / Math.max(R.flyEnd - R.flyStart, 1));
      const a = 0.09, b = 0.9;
      let u = clamp((p - a) / (b - a));
      u = u < 0.04 ? u * u / 0.08 : u > 0.96 ? 1 - (1 - u) ** 2 / 0.08 : u;   // soft start and stop
      runtime.flyU = u;
      // The line runs ahead of the camera, so the reader watches it draw across the ground.
      runtime.routeDraw = clamp(u + 55 / runtime.route.length);
      if (p < a) return CameraRig.lerpPose(this.poseFromView(V.high), this.flightPose(0), inOut(p / a));
      if (p > b) return CameraRig.lerpPose(this.flightPose(1), this.poseFromView(ev), inOut((p - b) / (1 - b)));
      return this.flightPose(u);
    }
    set("close");
    runtime.flyU = runtime.routeDraw = 1;
    return this.poseFromView({ ...ev, head: ev.head + sway });
  }

  /** Frame a set of ground points inside a layout slot, seen at a given pitch and heading. */
  fit(pts: { lon: number; lat: number }[], c: { lon: number; lat: number }, o: { pitch: number; head: number; slot: "panel" | "center"; pad: number; min: number }): View {
    const { KX, KZ } = this.world;
    const h = o.head * D2R;
    // Extent across and along the view direction, in km.
    let across = o.min, along = o.min;
    for (const p of pts) {
      const dx = (p.lon - c.lon) * KX, dz = -(p.lat - c.lat) * KZ;
      across = Math.max(across, 2 * Math.abs(dx * Math.cos(h) + dz * Math.sin(h)));
      along = Math.max(along, 2 * Math.abs(-dx * Math.sin(h) + dz * Math.cos(h)));
    }
    const s = runtime.slots[o.slot];
    const vw = window.innerWidth, vh = window.innerHeight;
    const t = Math.tan(this.camera.fov / 2 * D2R);
    const sp = Math.sin(o.pitch * D2R);
    const dist = Math.max(
      along * sp * o.pad / (2 * t) * (vh / Math.max(s.ah, 1)),
      across * o.pad / (2 * t * (vw / vh)) * (vw / Math.max(s.aw, 1)),
      // Never closer than the imagery holds up: at most 2.5 screen px per texel, or the ground turns to mush.
      this.world.texelKm(c.lon, c.lat) * vh / (2 * t * MAX_MAG),
    );
    return { lon: c.lon, lat: c.lat, dist, pitch: o.pitch, head: o.head, slot: o.slot, out: 0.8, border: 0.5, cloud: 0.2 };
  }

  private focusView(f: Focus): View {
    if (f.kind === "country") {
      const b = this.world.meta.bbox;
      const pts = [{ lon: 33.9, lat: 4.6 }, { lon: 41.9, lat: -4.7 }, { lon: 33.9, lat: -4.7 }, { lon: 41.9, lat: 4.6 }];
      return { ...this.fit(pts, { lon: (b.w + b.e) / 2 + 0.05, lat: -0.1 }, { pitch: 64, head: 0, slot: "panel", pad: 1.22, min: 100 }), out: 1, border: 1, cloud: 0.12 };
    }
    if (f.kind === "hub") return { ...this.fit(f.pts, f, { pitch: 44, head: f.head, slot: "panel", pad: 1.6, min: 40 }), out: 0.75, border: 0.25, cloud: 0.22 };
    return { ...this.fit(f.pts, f, { pitch: 52, head: f.head, slot: "panel", pad: 2.1, min: 20 }), out: 0.75, border: 0.2, cloud: 0.1 };
  }

  /** Explore mode: fly to whatever the visitor last tapped, in time rather than with scroll. */
  explore(time: number, reduce: boolean): Pose {
    runtime.phase = "explore";
    const E = runtime.explore, X = this.ex;
    const to = this.focusView(E.focus);
    if (E.seq !== X.seq) {
      // A first visit arrives from the whole country, so a deep link still flies in.
      X.from = X.cur ?? this.focusView({ kind: "country" });
      const gd = Math.hypot((to.lon - X.from.lon) * this.world.KX, (to.lat - X.from.lat) * this.world.KZ);
      const zoom = Math.abs(Math.log(to.dist / Math.max(X.from.dist, 1)));
      // A quick focus follows a swipe through the card strip: a short glide, no arc.
      const quick = E.focus.kind !== "country" && E.focus.quick;
      X.dur = quick ? clamp(0.6 + gd / 400 + zoom * 0.2, 0.7, 1.3) : clamp(1.1 + gd / 260 + zoom * 0.35, 1.2, 2.6);
      X.arc = quick ? 0 : clamp(gd / 400, 0, 0.35);
      X.t0 = time; X.seq = E.seq;
    }
    const t = reduce ? 1 : clamp((time - X.t0) / X.dur);
    const v = this.lerpView(X.from ?? to, to, inOut(t), X.arc);
    X.cur = v;
    const sway = reduce ? 0 : Math.sin(time * 0.06) * 1.6;
    return this.poseFromView({ ...v, head: v.head + sway * t });
  }

  /** Reduced motion: one held view per section, picked by what is on screen. */
  held(vw: number, vh: number): { key: string; pose: Pose } {
    const order: Phase[] = ["arrive", "why", "regions", "pause", "fly", "close"];
    let best: Phase = "arrive", bd = Infinity;
    for (const ph of order) {
      const el = runtime.sections[ph];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const d = r.top > vh * 0.5 ? r.top - vh * 0.5 : r.bottom < vh * 0.5 ? vh * 0.5 - r.bottom : 0;
      if (d < bd) { bd = d; best = ph; }
    }
    runtime.phase = best;
    const V = this.views;
    if (best === "arrive") return { key: best, pose: this.poseFromView(V.country) };
    if (best === "why") return { key: best, pose: this.poseFromView(V.oblique) };
    if (best === "pause") return { key: best, pose: this.poseFromView(V.high) };
    if (best === "regions") {
      // The rail scrolls natively here: the card nearest the middle wins.
      const mid = vw / 2;
      let bi = 0, bx = Infinity;
      runtime.railCards.forEach((el, i) => { const r = el.getBoundingClientRect(); const dx = Math.abs(r.left + r.width / 2 - mid); if (dx < bx) { bx = dx; bi = i; } });
      runtime.focus = bi;
      return { key: best + bi, pose: this.poseFromView(V[ORDER[bi]]) };
    }
    runtime.flyU = runtime.routeDraw = 1;
    return { key: "end", pose: this.poseFromView(this.endView(vw, vh)) };
  }
}
