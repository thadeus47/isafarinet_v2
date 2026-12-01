// Terrain, sky, cloud and route shaders. Colour is handled by hand: textures
// are raw sRGB, lighting runs in linear, output is re-encoded here.

export const TERRAIN_VERT = /* glsl */ `
attribute float aH;
attribute vec2 aG;
uniform float uExag;
#ifdef BASE
uniform vec4 uHole[NHOLE];
uniform float uHoleOn[NHOLE];
#endif
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying float vH;
void main() {
  float k = 0.001 * uExag;
  // position.y is only negative on a chunk's skirt: hang it below the edge.
  vec3 p = vec3(position.x, max(aH, 0.0) * k + min(position.y, 0.0), position.z);
#ifdef BASE
  // Sink the coarse terrain under each loaded region patch so the patch wins.
  vec2 xz = (modelMatrix * vec4(position.x, 0.0, position.z, 1.0)).xz;
  for (int i = 0; i < NHOLE; i++) {
    if (uHoleOn[i] <= 0.0) continue;
    vec4 b = uHole[i];
    vec2 q = (xz - b.xy) / (b.zw - b.xy);
    float e = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y));
    p.y -= uHoleOn[i] * smoothstep(0.05, 0.09, e) * 3.0;
  }
#endif
#ifdef PATCH
  p.y += 0.015;
#endif
  vN = normalize(vec3(-aG.x * k, 1.0, -aG.y * k));
  vH = aH;
  vUv = uv;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const TERRAIN_FRAG = /* glsl */ `
uniform vec3 uSun, uSunCol, uAmb, uCam, uFog, uEdge;
uniform float uFogN, uFogF, uTime, uCloudAmt, uBorder, uOut;
uniform sampler2D uMask, uCloud;
#ifdef BASE
uniform sampler2D uColLo, uColHi;
uniform vec4 uHiBox;
#else
uniform sampler2D uCol;
uniform vec4 uPatchUv;
uniform float uAlpha;
#endif
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying float vH;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
#ifdef BASE
  vec2 bu = vUv;
  vec3 alb = texture2D(uColLo, vUv).rgb;
  vec2 hu = (vUv - uHiBox.xy) / (uHiBox.zw - uHiBox.xy);
  float he = min(min(hu.x, 1.0 - hu.x), min(hu.y, 1.0 - hu.y));
  if (he > 0.0) alb = mix(alb, texture2D(uColHi, hu).rgb, smoothstep(0.0, 0.04, he));
#else
  vec2 bu = uPatchUv.xy + vUv * uPatchUv.zw;
  vec3 alb = texture2D(uCol, vUv).rgb;
#endif
  alb = lin(alb);
  // Open sea: the imagery mosaic seams offshore, so deep water is painted and reefs kept.
  alb = mix(alb, lin(vec3(0.04, 0.105, 0.135)), smoothstep(-8.0, -240.0, vH));

  vec3 n = normalize(vN);
  float dif = max(dot(n, uSun), 0.0);
  vec3 col = alb * (uAmb + uSunCol * dif * 1.05) * 1.08;

  float cl = texture2D(uCloud, vW.xz / 260.0 + vec2(uTime * 0.0040, uTime * 0.0016)).r;
  col *= 1.0 - uCloudAmt * 0.34 * smoothstep(0.52, 0.80, cl);

  // Kenya lit, its neighbours in shadow.
  vec3 m = texture2D(uMask, bu).rgb;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 outside = mix(vec3(l), col, 0.35) * 0.24;
  col = mix(mix(col, outside, uOut), col, m.r);
  col += lin(vec3(0.95, 0.88, 0.76)) * m.g * uBorder * 0.55;

#ifdef BASE
  float be = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  col = mix(lin(uEdge), col, smoothstep(0.0, 0.06, be));
#endif

  float d = distance(vW, uCam);
  float f = smoothstep(uFogN, uFogF, d);
  col = mix(col, lin(uFog), clamp(f * 0.97 + 0.05 * d / uFogF, 0.0, 1.0));
  vec3 o = pow(col, vec3(1.0 / 2.2));
  o = o * (1.0 + o * 0.05) / (1.0 + o * 0.09);
#ifdef PATCH
  float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  gl_FragColor = vec4(o, smoothstep(0.0, 0.07, e) * uAlpha);
#else
  gl_FragColor = vec4(o, 1.0);
#endif
}`;

export const SKY_VERT = /* glsl */ `
varying vec3 vD;
void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const SKY_FRAG = /* glsl */ `
uniform vec3 uFog, uEdge, uSun, uZen;
uniform float uGlow;
varying vec3 vD;
void main() {
  float y = vD.y;
  vec3 c = y > 0.0 ? mix(uFog, uZen, smoothstep(0.0, 0.42, y)) : mix(uFog, uEdge, smoothstep(0.0, 0.22, -y));
  float s = max(dot(normalize(vD), uSun), 0.0);
  c += vec3(1.0, 0.72, 0.42) * pow(s, 8.0) * 0.22 * uGlow * smoothstep(-0.05, 0.2, y + 0.1);
  gl_FragColor = vec4(c, 1.0);
}`;

export const CLOUD_VERT = /* glsl */ `
attribute vec3 iPos;
attribute float iSize;
attribute float iSeed;
uniform float uTime, uYS, uAmt, uFogF;
varying vec2 vUv;
varying float vD;
varying float vS;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 c = iPos;
  c.y *= uYS;
  c.x += uTime * 0.06 * (0.6 + iSeed);
  vec3 wp = c + (right * position.x + up * position.y * 0.6) * iSize;
  vD = distance(wp, cameraPosition);
  vUv = uv;
  vS = iSeed;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  // A puff the fragment shader would fade to nothing still costs its overdraw: drop it here.
  float dc = distance(c, cameraPosition);
  if (uAmt < 0.003 || dc + iSize < 3.0 || dc - iSize > uFogF * 1.2) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const CLOUD_FRAG = /* glsl */ `
uniform sampler2D uPuff;
uniform float uAmt, uFogF;
uniform vec3 uFog;
varying vec2 vUv;
varying float vD;
varying float vS;
void main() {
  vec2 uv = vUv;
  if (vS > 0.5) uv.x = 1.0 - uv.x;
  float a = texture2D(uPuff, uv).a;
  a *= uAmt * smoothstep(3.0, 18.0, vD) * (1.0 - smoothstep(uFogF * 0.7, uFogF * 1.2, vD));
  if (a < 0.004) discard;
  vec3 c = mix(vec3(0.62, 0.64, 0.68), vec3(1.0, 0.94, 0.86), smoothstep(0.15, 0.85, vUv.y));
  c = mix(c, uFog, smoothstep(0.0, uFogF, vD) * 0.6);
  gl_FragColor = vec4(c, a * 0.7);
}`;

export const ROUTE_VERT = /* glsl */ `
varying float vU;
varying float vD;
void main() {
  vU = uv.x;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vD = distance(w.xyz, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const ROUTE_FRAG = /* glsl */ `
uniform float uDraw;
uniform vec3 uCol;
varying float vU;
varying float vD;
void main() {
  if (vU > uDraw) discard;
  float head = smoothstep(uDraw - 0.01, uDraw, vU);
  // Fade the line where it passes right under the camera, so it never reads as a bar.
  float a = smoothstep(22.0, 95.0, vD);
  gl_FragColor = vec4(mix(uCol, vec3(1.0, 0.93, 0.82), head), a);
}`;
