import * as THREE from "three";
import { clamp, EXAG0, lerp, smooth, type Grid, type World } from "@/lib/geo/world";

/** Sample rows (or columns) a..b of a grid at a step, always ending on b so chunks meet exactly. */
function span(a: number, b: number, step: number) {
  const out: number[] = [];
  for (let i = a; i < b; i += step) out.push(i);
  out.push(b);
  return out;
}

/** A heightfield cut into n x n chunks, each built once per step in `steps` (fine to coarse),
 *  so the camera can cull chunks out of view and draw distant ones coarser. Chunk geometry
 *  is centred on `center`, so a THREE.LOD placed there measures distance to the chunk. */
export function gridChunks(world: World, g: Grid, steps: number[], n: number, skirt: number) {
  // Cut on the coarsest lattice, so every level of a chunk covers the same ground and meets its neighbours.
  const s = Math.max(...steps);
  const cut = (len: number) => Array.from({ length: n + 1 }, (_, k) => k === n ? len - 1 : Math.round(k * (len - 1) / n / s) * s);
  const ri = cut(g.h), cj = cut(g.w);
  const out: { center: THREE.Vector3; levels: THREE.BufferGeometry[] }[] = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    if (ri[a + 1] <= ri[a] || cj[b + 1] <= cj[b]) continue;
    const levels = steps.map((st) => gridGeometry(world, g, st, [ri[a], ri[a + 1], cj[b], cj[b + 1]], skirt));
    const c = levels[0].boundingSphere!.center;
    const center = new THREE.Vector3(c.x, 0, c.z);
    for (const geo of levels) geo.translate(-center.x, 0, -center.z);
    out.push({ center, levels });
  }
  return out;
}

/** A heightfield as a mesh. Heights and slopes ride as attributes so the
 *  shader can re-exaggerate the relief without rebuilding geometry. `win`
 *  limits it to rows i0..i1 and columns j0..j1 of the grid; `skirt` hangs a
 *  strip that far below every edge, hiding cracks against a coarser neighbour. */
export function gridGeometry(world: World, g: Grid, step: number, win?: [number, number, number, number], skirt = 0) {
  const { X, Z, KX, KZ } = world;
  const [i0, i1, j0, j1] = win ?? [0, g.h - 1, 0, g.w - 1];
  const I = span(i0, i1, step), J = span(j0, j1, step);
  const cols = J.length, rows = I.length;
  // The edge ring, walked once around; skirt vertices copy it.
  const ring: number[] = [];
  if (skirt > 0) {
    for (let c = 0; c < cols; c++) ring.push(c);
    for (let r = 1; r < rows; r++) ring.push(r * cols + cols - 1);
    for (let c = cols - 2; c >= 0; c--) ring.push((rows - 1) * cols + c);
    for (let r = rows - 2; r >= 0; r--) ring.push(r * cols);
  }
  const grid = cols * rows, n = grid + ring.length;
  const pos = new Float32Array(n * 3), hA = new Float32Array(n), gA = new Float32Array(n * 2), uv = new Float32Array(n * 2);
  const dLon = (g.box.e - g.box.w) / (g.w - 1), dLat = (g.box.n - g.box.s) / (g.h - 1);
  const at = (i: number, j: number) => Math.max(g.d[clamp(i, 0, g.h - 1) * g.w + clamp(j, 0, g.w - 1)], 0);
  let k = 0;
  for (let r = 0; r < rows; r++) {
    const i = I[r];
    for (let c = 0; c < cols; c++, k++) {
      const j = J[c];
      pos[k * 3] = X(g.box.w + j * dLon);
      // The shader lifts by aH; y here only gives the bounding sphere the tallest relief, for culling.
      pos[k * 3 + 1] = Math.max(g.d[i * g.w + j], 0) * 0.001 * EXAG0;
      pos[k * 3 + 2] = Z(g.box.n - i * dLat);
      hA[k] = g.d[i * g.w + j];
      const jl = Math.max(j - step, 0), jr = Math.min(j + step, g.w - 1);
      const iu = Math.max(i - step, 0), id = Math.min(i + step, g.h - 1);
      gA[k * 2] = (at(i, jr) - at(i, jl)) / ((jr - jl) * dLon * KX);
      gA[k * 2 + 1] = (at(id, j) - at(iu, j)) / ((id - iu) * dLat * KZ);
      uv[k * 2] = j / (g.w - 1);
      uv[k * 2 + 1] = i / (g.h - 1);
    }
  }
  // Skirt vertices: the edge copied, with a negative y the shader adds as a drop.
  for (const [m, v] of ring.entries()) {
    const sk = grid + m;
    pos[sk * 3] = pos[v * 3]; pos[sk * 3 + 1] = -skirt; pos[sk * 3 + 2] = pos[v * 3 + 2];
    hA[sk] = hA[v]; gA[sk * 2] = gA[v * 2]; gA[sk * 2 + 1] = gA[v * 2 + 1]; uv[sk * 2] = uv[v * 2]; uv[sk * 2 + 1] = uv[v * 2 + 1];
  }
  const idx = new Uint32Array((cols - 1) * (rows - 1) * 6 + ring.length * 12);
  let q = 0;
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    idx[q++] = a; idx[q++] = d; idx[q++] = b;
    idx[q++] = b; idx[q++] = d; idx[q++] = e;
  }
  for (let m = 0; m < ring.length; m++) {
    // Both windings, so the strip shows from either side of the crack.
    const a = ring[m], b = ring[(m + 1) % ring.length], sa = grid + m, sb = grid + (m + 1) % ring.length;
    idx[q++] = a; idx[q++] = sa; idx[q++] = b; idx[q++] = b; idx[q++] = sa; idx[q++] = sb;
    idx[q++] = a; idx[q++] = b; idx[q++] = sa; idx[q++] = b; idx[q++] = sb; idx[q++] = sa;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aH", new THREE.BufferAttribute(hA, 1));
  geo.setAttribute("aG", new THREE.BufferAttribute(gA, 2));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** Tileable value-noise fbm, for cloud shadows. */
export function cloudNoise(size = 256) {
  const rnd = (x: number, y: number, s: number) => {
    const v = Math.sin((x % s) * 127.1 + (y % s) * 311.7 + s * 17.0) * 43758.5453;
    return v - Math.floor(v);
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5;
    for (let o = 0, s = 4; o < 5; o++, s *= 2, amp *= 0.5) {
      const fx = x / size * s, fy = y / size * s;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
      v += amp * lerp(lerp(rnd(ix, iy, s), rnd(ix + 1, iy, s), tx), lerp(rnd(ix, iy + 1, s), rnd(ix + 1, iy + 1, s), tx), ty);
    }
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round(clamp(v) * 255);
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** A soft cumulus puff: fbm noise under a flattened radial falloff, so the
 *  edge breaks up like vapour instead of reading as a disc. */
export function puffTexture(size = 128) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(size, size);
  const rnd = (x: number, y: number, s: number) => { const v = Math.sin(x * 12.9898 + y * 78.233 + s * 4.1) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.55;
    for (let o = 0, s = 3; o < 5; o++, s *= 2, amp *= 0.5) {
      const fx = x / size * s, fy = y / size * s, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
      v += amp * lerp(lerp(rnd(ix, iy, s), rnd(ix + 1, iy, s), tx), lerp(rnd(ix, iy + 1, s), rnd(ix + 1, iy + 1, s), tx), ty);
    }
    const dx = (x / size - 0.5) * 2, dy = (y / size - 0.58) * 2.6;
    const fall = clamp(1 - Math.sqrt(dx * dx + dy * dy));
    const a = clamp((v * 1.25 - 0.55) * 2.2) * fall * fall;
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(a * 200);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}

/** Clusters over the highlands, where afternoon cloud actually builds. */
export function cloudInstances(world: World, exag: number) {
  const seeds: [number, number, number][] = [
    [-0.42, 36.68, 26], [-0.15, 37.30, 24], [-3.40, 38.36, 10], [-0.62, 35.75, 18], [-1.40, 36.65, 8],
    [-2.1, 37.6, 10], [-1.0, 36.9, 12], [-3.9, 39.2, 8], [-1.6, 35.4, 10], [-0.3, 36.2, 10],
  ];
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos: number[] = [], size: number[] = [], sd: number[] = [];
  for (const [la, lo, n] of seeds) {
    for (let i = 0; i < n; i++) {
      const lat = la + (r() - 0.5) * 0.7, lon = lo + (r() - 0.5) * 0.8;
      const hk = Math.max(world.elevation(lon, lat), 0) / 1000;
      pos.push(world.X(lon), (Math.max(hk, 1.2) + 1.4 + r() * 1.6) * exag, world.Z(lat));
      size.push(8 + r() * 14);
      sd.push(r());
    }
  }
  return { pos: new Float32Array(pos), size: new Float32Array(size), seed: new Float32Array(sd), count: size.length };
}
