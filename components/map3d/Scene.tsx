"use client";
// The 3D map: a React Three Fiber island. Loaded with next/dynamic and
// ssr: false, so it never blocks the first paint (TECHNICAL-PLAN §3D map).
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { type Box, clamp, coord, EXAG0, fmt, lerp, loadGrid, ORDER, SHORT, TERRAIN, type World } from "@/lib/geo/world";
import { legAt, type Route } from "@/lib/trip/route";
import { runtime, type Focus } from "@/lib/runtime";
import { hourFor, lightAt } from "@/lib/sky";
import { CameraRig, type Pose } from "./CameraRig";
import { cloudInstances, cloudNoise, gridChunks, puffTexture } from "./geometry";
import { CLOUD_FRAG, CLOUD_VERT, ROUTE_FRAG, ROUTE_VERT, SKY_FRAG, SKY_VERT, TERRAIN_FRAG, TERRAIN_VERT } from "./shaders";

const EDGE = new THREE.Color("#0C110F");
const ACCENT = new THREE.Color("#E8743B");
const isPhone = () => window.innerWidth <= 860;

type Shared = Record<string, THREE.IUniform>;

function makeShared(): Shared {
  // Start on the target light, so the first frame does not fade in from another hour.
  const L = lightAt(hourFor(runtime.light));
  return {
    uExag: { value: EXAG0 },
    uSun: { value: new THREE.Vector3(...L.sun) },
    uSunCol: { value: new THREE.Vector3(...L.sunCol) },
    uAmb: { value: new THREE.Vector3(...L.amb) },
    uCam: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Vector3(...L.fog) },
    uZen: { value: new THREE.Vector3(...L.zen) },
    uGlow: { value: L.glow },
    uEdge: { value: new THREE.Vector3(EDGE.r, EDGE.g, EDGE.b) },
    uFogN: { value: 400 }, uFogF: { value: 2000 },
    uTime: { value: 0 },
    uCloudAmt: { value: 0.3 },
    uBorder: { value: 1 },
    uOut: { value: 1 },
    uMask: { value: null },
    uCloud: { value: null },
  };
}

function loadTex(url: string, aniso: number) {
  return new Promise<THREE.Texture>((res, rej) => new THREE.TextureLoader().load(url, (t) => {
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = aniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    res(t);
  }, undefined, rej));
}

/* ----------------------------------------------------------------- terrain -- */
/** A heightfield as culled chunks sharing one material. Each chunk is a THREE.LOD,
 *  so the GPU draws only what is in view, and distant ground at a coarser step:
 *  sub-pixel triangles were most of the frame on a weak GPU. */
function terrainGroup(world: World, grid: Parameters<typeof gridChunks>[1], lod: Lod, n: number, mat: THREE.Material, order: number) {
  const g = new THREE.Group();
  for (const { center, levels } of gridChunks(world, grid, lod.steps, n, lod.skirt)) {
    const l = new THREE.LOD();
    l.position.copy(center);
    levels.forEach((geo, i) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = order;
      l.addLevel(m, lod.dist[i], 0.1);
    });
    g.add(l);
  }
  return g;
}

type Lod = { steps: number[]; dist: number[]; skirt: number };
// Distances in km from camera to chunk centre. A cell should stay a few screen pixels wide:
// country cells are ~1.5 km, patch cells ~0.2 km.
const BASE_LOD: Lod = { steps: [1, 2, 4], dist: [0, 700, 1400], skirt: 1.2 };
const PATCH_LOD: Lod = { steps: [1, 2, 4], dist: [0, 90, 180], skirt: 0.4 };
const PHONE_BASE_LOD: Lod = { steps: [2, 4], dist: [0, 1000], skirt: 1.2 };
const PHONE_PATCH_LOD: Lod = { steps: [2, 4], dist: [0, 140], skirt: 0.4 };

type PatchSpec = { id: string; file: string; box: Box; grid: number; index: number; units: number };

/** Places the explore camera is heading for: the focus and everything it frames. */
function focusBox(f: Focus): Box | null {
  if (f.kind === "country") return null;
  const pad = 0.25;
  let w = f.lon, e = f.lon, s = f.lat, n = f.lat;
  for (const p of f.pts) { w = Math.min(w, p.lon); e = Math.max(e, p.lon); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
  return { w: w - pad, e: e + pad, s: s - pad, n: n + pad };
}
const overlaps = (a: Box, b: Box) => a.w < b.e && b.w < a.e && a.s < b.n && b.s < a.n;

function Terrain({ world, shared, onReady, onPatches }: { world: World; shared: Shared; onReady: () => void; onPatches: () => void }) {
  const { gl, scene } = useThree();
  // One hole per patch that can ever load: the six regions, then the on-demand detail.
  const specs = useMemo<PatchSpec[]>(() => [
    ...ORDER.map((id, i) => ({ id, file: `r-${id}`, box: world.meta.regions[id].box, grid: world.meta.regions[id].grid, index: i, units: -4 })),
    ...(world.meta.detail ?? []).map((d, i) => ({ id: `d-${d.id}`, file: `d-${d.id}`, box: d.box, grid: d.grid, index: ORDER.length + i, units: -6 })),
  ], [world]);
  const holes = useMemo(() => specs.map(() => new THREE.Vector4(0, 0, 1, 1)), [specs]);
  const holeOn = useMemo(() => specs.map(() => 0), [specs]);
  const mats = useRef<{ id: string; mat: THREE.ShaderMaterial }[]>([]);
  const want = useRef<((s: PatchSpec) => void) | null>(null);
  const seen = useRef(-1);

  useEffect(() => {
    let dead = false;
    const owned: THREE.Object3D[] = [];
    const asked = new Set<string>();
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const { meta } = world, BB = meta.bbox, C = meta.corridor;
    const phone = isPhone();

    // z12 imagery and a finer heightfield over one patch of ground.
    async function addPatch(s: PatchSpec) {
      if (asked.has(s.id)) return;
      asked.add(s.id);
      try {
        const [grid, col] = await Promise.all([loadGrid(`${TERRAIN}/${s.file}-h.bin`, s.grid, s.grid, s.box), loadTex(`${TERRAIN}/${s.file}-c.jpg`, aniso)]);
        if (dead) { col.dispose(); return; }
        // Upload now, so the first frame that draws the patch does not stall on it mid-flight.
        gl.initTexture(col);
        const pu = new THREE.Vector4((s.box.w - BB.w) / (BB.e - BB.w), (BB.n - s.box.n) / (BB.n - BB.s), (s.box.e - s.box.w) / (BB.e - BB.w), (s.box.n - s.box.s) / (BB.n - BB.s));
        const mat = new THREE.ShaderMaterial({
          defines: { PATCH: 1, NHOLE: specs.length }, transparent: true,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: s.units,
          uniforms: { ...shared, uCol: { value: col }, uPatchUv: { value: pu }, uAlpha: { value: 0 } },
          vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG,
        });
        const mesh = terrainGroup(world, grid, phone ? PHONE_PATCH_LOD : PATCH_LOD, 4, mat, 1);
        scene.add(mesh); owned.push(mesh);
        holes[s.index].set(world.X(s.box.w), world.Z(s.box.n), world.X(s.box.e), world.Z(s.box.s));
        world.patches.set(s.id, { id: s.id, index: s.index, grid, box: s.box, alpha: 0 });
        mats.current.push({ id: s.id, mat });
      } catch { /* a missing patch leaves the coarse terrain in place */ }
    }

    (async () => {
      const [lo, hi, mask] = await Promise.all([
        loadTex(`${TERRAIN}/country-c.jpg`, aniso), loadTex(`${TERRAIN}/corridor-c.jpg`, aniso), loadTex(`${TERRAIN}/kenya-mask.png`, aniso),
      ]);
      if (dead) return;
      shared.uMask.value = mask;
      shared.uCloud.value = cloudNoise();
      const hiBox = new THREE.Vector4(
        (C.w - BB.w) / (BB.e - BB.w), (BB.n - C.n) / (BB.n - BB.s),
        (C.e - BB.w) / (BB.e - BB.w), (BB.n - C.s) / (BB.n - BB.s));
      const base = terrainGroup(world, world.country, phone ? PHONE_BASE_LOD : BASE_LOD, 10, new THREE.ShaderMaterial({
        defines: { BASE: 1, NHOLE: specs.length },
        uniforms: { ...shared, uColLo: { value: lo }, uColHi: { value: hi }, uHiBox: { value: hiBox }, uHole: { value: holes }, uHoleOn: { value: holeOn } },
        vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG,
      }), 0);
      scene.add(base); owned.push(base);
      onReady();
      want.current = (s) => { void addPatch(s); };
      seen.current = -1;

      // The launch regions, all at once, nearest the explore focus first.
      const fb = runtime.mode === "explore" ? focusBox(runtime.explore.focus) : null;
      const regions = specs.slice(0, ORDER.length).sort((a, b) => Number(!!fb && overlaps(b.box, fb)) - Number(!!fb && overlaps(a.box, fb)));
      await Promise.all(regions.map(addPatch));
      if (!dead) setTimeout(onPatches, 1200);
    })();
    return () => {
      dead = true;
      want.current = null;
      mats.current = [];
      owned.forEach((o) => {
        scene.remove(o);
        let mat: THREE.ShaderMaterial | undefined;
        o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); mat = m.material as THREE.ShaderMaterial; } });
        (mat?.uniforms.uCol?.value as THREE.Texture | undefined)?.dispose(); mat?.dispose();
      });
      for (const s of specs) world.patches.delete(s.id);
    };
  }, [world, shared, gl, scene, specs, holes, holeOn, onReady, onPatches]);

  useFrame(() => {
    // Explore: stream in the detail patches under wherever the camera is heading.
    const E = runtime.explore;
    if (want.current && runtime.mode === "explore" && E.seq !== seen.current) {
      seen.current = E.seq;
      const fb = focusBox(E.focus);
      if (fb) for (const s of specs.slice(ORDER.length)) if (overlaps(s.box, fb)) want.current(s);
    }
    for (const { id, mat } of mats.current) {
      const p = world.patches.get(id);
      if (p && p.alpha < 1) { p.alpha = Math.min(1, p.alpha + 0.03); mat.uniforms.uAlpha.value = p.alpha; holeOn[p.index] = p.alpha; }
    }
  });
  return null;
}

/* --------------------------------------------------------------------- sky -- */
function Sky({ shared }: { shared: Shared }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uFog: shared.uFog, uEdge: shared.uEdge, uSun: shared.uSun, uZen: shared.uZen, uGlow: shared.uGlow },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
  }), [shared]);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (!m) return;
    m.position.copy(camera.position);
    // Always inside the far plane, or the sky is clipped to the clear colour.
    m.scale.setScalar((camera as THREE.PerspectiveCamera).far * 0.9);
  });
  return (
    <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[1, 48, 24]} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ clouds -- */
function Clouds({ world, shared }: { world: World; shared: Shared }) {
  const { geo, mat } = useMemo(() => {
    const inst = cloudInstances(world, EXAG0);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("iPos", new THREE.InstancedBufferAttribute(inst.pos, 3));
    g.setAttribute("iSize", new THREE.InstancedBufferAttribute(inst.size, 1));
    g.setAttribute("iSeed", new THREE.InstancedBufferAttribute(inst.seed, 1));
    g.instanceCount = inst.count;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uPuff: { value: puffTexture() }, uAmt: shared.uCloudAmt, uTime: shared.uTime, uFog: shared.uFog, uFogF: shared.uFogF, uYS: { value: 1 } },
      vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG,
    });
    return { geo: g, mat: m };
  }, [world, shared]);
  useFrame(() => { mat.uniforms.uYS.value = world.exag / EXAG0; });
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />;
}

/* ------------------------------------------------------------------- route -- */
function RouteLine({ world, route }: { world: World; route: Route }) {
  const { tube, line } = useMemo(() => {
    const pts = route.samples.map((q) => new THREE.Vector3(q.x, q.h * 0.001 * EXAG0 + 0.9, q.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2);
    const t = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(pts.length * 2, 4000), 0.18, 6, false), new THREE.ShaderMaterial({
      uniforms: { uDraw: { value: 0 }, uCol: { value: new THREE.Vector3(ACCENT.r, ACCENT.g, ACCENT.b) } },
      vertexShader: ROUTE_VERT, fragmentShader: ROUTE_FRAG, transparent: true, depthWrite: false,
    }));
    t.renderOrder = 2;
    // A one-pixel line too, so the route still reads from a country-scale camera.
    const lp = route.samples.map((q) => new THREE.Vector3(q.x, q.h * 0.001 * EXAG0 + 1.4, q.z));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(lp), new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9 }));
    l.renderOrder = 2;
    return { tube: t, line: l };
  }, [route]);
  useEffect(() => () => {
    tube.geometry.dispose(); (tube.material as THREE.Material).dispose();
    line.geometry.dispose(); (line.material as THREE.Material).dispose();
  }, [tube, line]);
  useFrame(() => {
    const u = runtime.routeDraw, ys = Math.max(world.exag / EXAG0, 0.02);
    (tube.material as THREE.ShaderMaterial).uniforms.uDraw.value = u;
    line.geometry.setDrawRange(0, Math.round(route.samples.length * u));
    tube.visible = line.visible = u > 0.0005;
    tube.scale.y = line.scale.y = ys;
  });
  return (<><primitive object={tube} /><primitive object={line} /></>);
}

/* --------------------------------------------------------------------- rig -- */
function Rig({ world, shared, reduce }: { world: World; shared: Shared; reduce: boolean }) {
  const { camera, gl, size } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const rig = useMemo(() => new CameraRig(world, cam), [world, cam]);
  const lean = useRef({ x: 0, y: 0 });
  const lastKey = useRef<string | null>(null);
  const v3 = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const ray = useMemo(() => ({ d: new THREE.Vector3(), o: new THREE.Vector3() }), []);
  const fine = useMemo(() => window.matchMedia("(hover: hover) and (pointer: fine)").matches, []);
  const sky = useRef({ at: -1e9, mode: runtime.light, L: lightAt(hourFor(runtime.light)) });

  useEffect(() => { rig.layout(size.width, size.height, isPhone()); }, [rig, size.width, size.height]);
  useEffect(() => {
    const relayout = () => rig.layout(window.innerWidth, window.innerHeight, isPhone());
    window.addEventListener("sc:layout", relayout);
    return () => window.removeEventListener("sc:layout", relayout);
  }, [rig]);

  function groundUnderPointer(pose: Pose) {
    const { LON, LAT } = world;
    const nx = runtime.mouse.x / size.width * 2 - 1, ny = -(runtime.mouse.y / size.height) * 2 + 1;
    ray.o.copy(cam.position);
    ray.d.set(nx, ny, 0.5).unproject(cam).sub(ray.o).normalize();
    const far = ray.o.distanceTo(pose.tgt) * 4;
    const below = (t: number) => {
      const px = ray.o.x + ray.d.x * t, py = ray.o.y + ray.d.y * t, pz = ray.o.z + ray.d.z * t;
      return py <= world.groundY(LON(px), LAT(pz));
    };
    let prev = 0, hit = -1;
    for (let i = 1; i <= 160; i++) { const t = far * (i / 160) ** 1.6; if (below(t)) { hit = t; break; } prev = t; }
    if (hit < 0) return null;
    let a = prev, b = hit;
    for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (below(m)) b = m; else a = m; }
    const lon = LON(ray.o.x + ray.d.x * b), lat = LAT(ray.o.z + ray.d.z * b);
    return world.inBounds(lon, lat) ? { lon, lat } : null;
  }

  useFrame(({ clock }) => {
    if (!runtime.ranges.ready) return;
    const vw = size.width, vh = size.height, time = clock.elapsedTime;
    const { LON, LAT, X, Z } = world;
    const E0 = runtime.el;
    world.exag = lerp(world.exag, runtime.exagTarget, reduce ? 1 : 0.08);
    shared.uExag.value = world.exag;
    shared.uTime.value = reduce ? 0 : time;

    // Time of day: re-read the clock every few seconds and ease the light towards it.
    const S = sky.current;
    if (S.mode !== runtime.light || time - S.at > 5) { S.mode = runtime.light; S.at = time; S.L = lightAt(hourFor(runtime.light)); }
    const k = reduce ? 1 : 0.035;
    (shared.uSun.value as THREE.Vector3).lerp(v3.set(...S.L.sun), k).normalize();
    (shared.uSunCol.value as THREE.Vector3).lerp(v3.set(...S.L.sunCol), k);
    (shared.uAmb.value as THREE.Vector3).lerp(v3.set(...S.L.amb), k);
    (shared.uFog.value as THREE.Vector3).lerp(v3.set(...S.L.fog), k);
    (shared.uZen.value as THREE.Vector3).lerp(v3.set(...S.L.zen), k);
    shared.uGlow.value = lerp(shared.uGlow.value, S.L.glow, k);

    let pose: Pose;
    const exploring = runtime.mode === "explore";
    if (exploring) {
      pose = rig.explore(time, reduce);
    } else if (reduce) {
      const h = rig.held(vw, vh);
      pose = h.pose;
      if (h.key !== lastKey.current) {
        // A short fade instead of a camera move.
        if (lastKey.current !== null) gsap.fromTo(gl.domElement, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: "none" });
        lastKey.current = h.key;
      }
    } else {
      pose = rig.target(time, vw, vh, false);
    }

    // Lean: the world shifts a little with the pointer, the way a room does.
    const L = lean.current, m = runtime.mouse;
    const leaning = fine && !reduce && runtime.phase !== "fly" && m.on;
    L.x = lerp(L.x, leaning ? m.x / vw - 0.5 : 0, 0.04);
    L.y = lerp(L.y, leaning ? m.y / vh - 0.5 : 0, 0.04);
    const D = pose.pos.distanceTo(pose.tgt);
    right.subVectors(pose.tgt, pose.pos).cross(cam.up).normalize();
    cam.position.copy(pose.pos).addScaledVector(right, L.x * D * 0.025);
    cam.position.y -= L.y * D * 0.015;
    cam.lookAt(pose.tgt);
    const alt = cam.position.y - world.groundY(LON(cam.position.x), LAT(cam.position.z));
    cam.near = clamp(alt * 0.08, 0.05, 50);
    cam.far = Math.max(D * 10 + 3000, 5000);
    cam.setViewOffset(vw, vh, -pose.sx, -pose.sy, vw, vh);
    cam.updateProjectionMatrix();

    (shared.uCam.value as THREE.Vector3).copy(cam.position);
    shared.uFogN.value = pose.fogN; shared.uFogF.value = pose.fogF;
    shared.uCloudAmt.value = pose.cloud * clamp((world.exag - 0.3) / 2.3);
    shared.uOut.value = pose.out; shared.uBorder.value = pose.border;

    if (exploring) {
      // Markers: real links in the DOM, placed over their spot on the terrain.
      for (const mk of runtime.markers.values()) {
        v3.set(X(mk.lon), world.groundY(mk.lon, mk.lat) + mk.lift, Z(mk.lat)).project(cam);
        mk.vis = v3.z < 1 && Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.15;
        mk.x = (v3.x + 1) / 2 * vw; mk.y = (1 - v3.y) / 2 * vh;
        mk.el.style.visibility = mk.vis ? "" : "hidden";
        if (mk.vis) mk.el.style.transform = `translate3d(${mk.x.toFixed(1)}px, ${mk.y.toFixed(1)}px, 0)`;
      }
      runtime.onProject?.();
      E0.surface?.setAttribute("data-sc-verify-state", [cam.position.x, cam.position.y, cam.position.z].map((n) => Math.round(n)).join(","));
      return;
    }

    // Pins: real buttons in the DOM, placed over their spot on the terrain.
    const ph = runtime.phase;
    const labels = ph === "arrive" || ph === "why" || ph === "pause" || ph === "close";
    const ri = ph === "regions" ? clamp(Math.round(runtime.focus), 0, 5) : -1;
    const route = runtime.route;
    for (const id of ORDER) {
      const el = runtime.pins.get(id);
      if (!el) continue;
      const p = world.meta.regions[id].pin;
      v3.set(X(p.lon), world.groundY(p.lon, p.lat) + 0.4, Z(p.lat)).project(cam);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && ph !== "fly";
      el.style.opacity = vis ? "" : "0";
      el.style.pointerEvents = vis ? "" : "none";
      if (!vis) continue;
      el.style.transform = `translate3d(${((v3.x + 1) / 2 * vw - 9).toFixed(1)}px, ${((1 - v3.y) / 2 * vh - 12).toFixed(1)}px, 0)`;
      el.classList.toggle("is-dot", !(labels || ORDER[ri] === id));
      el.classList.toggle("is-dim", (ph === "pause" || ph === "close") && !!route && route.ids.length < 6 && !route.ids.includes(id));
    }

    // Telemetry.
    const E = runtime.el;
    let q: { lon: number; lat: number } | null = null, key = "Centre";
    if (m.on && (fine || performance.now() - m.tap < 4000) && ph !== "fly") { q = groundUnderPointer(pose); if (q) key = fine ? "Cursor" : "Tap"; }
    if (!q) {
      q = ph === "fly" ? { lon: LON(cam.position.x), lat: LAT(cam.position.z) } : { lon: LON(pose.tgt.x), lat: LAT(pose.tgt.z) };
      key = ph === "fly" ? "Below" : "Centre";
    }
    if (E.readKey) E.readKey.textContent = key;
    if (E.readElev) E.readElev.textContent = `${fmt(Math.max(world.elevation(q.lon, q.lat), 0))} m`;
    if (E.readPos) E.readPos.textContent = coord(q.lat, q.lon);
    if (ph === "fly" && route) {
      const S = route.samples, i = Math.min(S.length - 1, Math.round(runtime.flyU * (S.length - 1)));
      const leg = legAt(route, S[i].s);
      if (E.hudLeg) E.hudLeg.textContent = `${SHORT[route.ids[leg]]} → ${SHORT[route.ids[leg + 1]]}`;
      if (E.hudKm) E.hudKm.textContent = fmt(S[i].s);
      if (E.hudGround) E.hudGround.textContent = fmt(S[i].h);
    }
    const u = runtime.routeDraw;
    runtime.profRect?.setAttribute("width", (u * 300).toFixed(1));
    runtime.profHead?.setAttribute("x1", (u * 300).toFixed(1));
    runtime.profHead?.setAttribute("x2", (u * 300).toFixed(1));
    E.profile?.classList.toggle("is-flying", ph === "fly");
    runtime.sideButtons.forEach((b, i) => b.setAttribute("aria-current", String(i === ri)));
    runtime.railCards.forEach((c, i) => c.classList.toggle("is-focus", i === ri));
    E.surface?.setAttribute("data-sc-verify-state", [cam.position.x, cam.position.y, cam.position.z, u * 100].map((n) => Math.round(n)).join(","));
  });
  return null;
}

/* ------------------------------------------------------------- resolution -- */
/** On a GPU that cannot keep up, give back pixel density before smoothness: step the
 *  pixel ratio down towards 1 CSS px (never below, so the map never goes soft). One way only, so it cannot oscillate. */
function AdaptiveDpr() {
  const { gl, setDpr } = useThree();
  const acc = useRef({ t: 0, n: 0, slow: 0 });
  useFrame((_, dt) => {
    const a = acc.current, dpr = gl.getPixelRatio();
    if (dpr <= 1 || dt > 0.5 || document.hidden) return;   // a stall from a tab switch says nothing about the GPU
    a.t += dt; a.n++;
    if (a.t < 1) return;
    a.slow = a.t / a.n > 1 / 40 ? a.slow + 1 : 0;           // under 40 fps for a whole second
    a.t = a.n = 0;
    if (a.slow >= 2) { a.slow = 0; setDpr(Math.max(1, Math.round((dpr - 0.25) * 4) / 4)); }
  });
  return null;
}

/* ------------------------------------------------------------------- scene -- */
export default function Scene({ world, route, onPatches }: { world: World; route: Route | null; onPatches: () => void }) {
  const shared = useMemo(() => makeShared(), []);
  const [reduce] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [dpr] = useState(() => Math.min(window.devicePixelRatio || 1, isPhone() ? 1.5 : 1.75));
  const onReady = useMemo(() => () => {
    // Two frames after the base terrain exists, swap the poster for the live map.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      runtime.glReady = true;
      document.documentElement.classList.add("gl-ready");
    }));
  }, []);

  return (
    <Canvas
      className="surface__gl"
      flat linear
      dpr={dpr}
      gl={{ antialias: !isPhone(), powerPreference: "high-performance", alpha: false }}
      camera={{ fov: 32, near: 0.5, far: 12000, position: [0, 2000, 0] }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor(EDGE);
        if (process.env.NODE_ENV !== "production") (window as unknown as { __gl: unknown }).__gl = { gl, scene };
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Terrain world={world} shared={shared} onReady={onReady} onPatches={onPatches} />
      <Sky shared={shared} />
      <Clouds world={world} shared={shared} />
      {route && <RouteLine world={world} route={route} />}
      <Rig world={world} shared={shared} reduce={reduce} />
      <AdaptiveDpr />
    </Canvas>
  );
}
