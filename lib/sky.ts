// Time-of-day light for the map. Kenya sits on the equator, so the sun rises
// near 06:30 and sets near 18:40 all year. Light is keyed by the hour in
// Nairobi; the scene eases towards it, so a change reads as the day turning.
// Scene axes: +X east, +Y up, +Z south.

export type LightMode = "now" | "sunrise" | "midday" | "sunset" | "night";
export const LIGHT_MODES: LightMode[] = ["now", "sunrise", "midday", "sunset", "night"];
export const LIGHT_LABEL: Record<LightMode, string> = { now: "Kenya now", sunrise: "Sunrise", midday: "Midday", sunset: "Sunset", night: "Night" };
const FIXED: Record<Exclude<LightMode, "now">, number> = { sunrise: 6.7, midday: 12.5, sunset: 18.25, night: 21 };

type RGB = [number, number, number];
export type Light = { sun: RGB; sunCol: RGB; amb: RGB; fog: RGB; zen: RGB; glow: number };
type Key = { h: number; elev: number; sunCol: RGB; amb: RGB; fog: RGB; zen: RGB; glow: number };

const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;

// Night is moonlight, kept bright enough that the map still reads.
const NIGHT: Omit<Key, "h"> = { elev: 35, sunCol: [0.36, 0.42, 0.62], amb: [0.26, 0.3, 0.42], fog: hex("#39404F"), zen: [0.06, 0.09, 0.18], glow: 0 };
const KEYS: Key[] = [
  { h: 5.6, ...NIGHT },
  { h: 6.7, elev: 4, sunCol: [1.0, 0.56, 0.34], amb: [0.42, 0.4, 0.5], fog: hex("#D6A68C"), zen: [0.34, 0.4, 0.6], glow: 1 },
  { h: 9.0, elev: 36, sunCol: [1.0, 0.9, 0.78], amb: [0.5, 0.55, 0.62], fog: hex("#CDC8B8"), zen: [0.3, 0.46, 0.66], glow: 0.5 },
  { h: 12.5, elev: 78, sunCol: [1.0, 0.96, 0.88], amb: [0.54, 0.58, 0.64], fog: hex("#D0CCBF"), zen: [0.28, 0.46, 0.7], glow: 0.35 },
  // The original afternoon look of the map.
  { h: 15.6, elev: 26, sunCol: [0.95, 0.8, 0.63], amb: [0.5, 0.55, 0.62], fog: hex("#CDC3AE"), zen: [0.3, 0.44, 0.6], glow: 0.6 },
  { h: 18.25, elev: 4, sunCol: [1.05, 0.5, 0.26], amb: [0.46, 0.36, 0.42], fog: hex("#D48A62"), zen: [0.22, 0.24, 0.42], glow: 1.3 },
  { h: 19.0, elev: -3, sunCol: [0.55, 0.34, 0.4], amb: [0.32, 0.28, 0.4], fog: hex("#6A5468"), zen: [0.1, 0.12, 0.26], glow: 0.5 },
  { h: 20.0, ...NIGHT },
];

export function nairobiHour(d = new Date()) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(d);
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return n("hour") + n("minute") / 60;
}
export const hourFor = (m: LightMode) => (m === "now" ? nairobiHour() : FIXED[m]);

const mix3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function lightAt(hour: number): Light {
  let a = KEYS[KEYS.length - 1], b = KEYS[0], t = 0;
  if (hour >= KEYS[0].h && hour < KEYS[KEYS.length - 1].h) {
    const i = KEYS.findIndex((k) => k.h > hour);
    a = KEYS[i - 1]; b = KEYS[i];
    t = (hour - a.h) / (b.h - a.h);
  }
  t = t * t * (3 - 2 * t);
  const elev = a.elev + (b.elev - a.elev) * t;
  // Morning sun from the east, evening from the west; at night the moon is high in the east.
  const day = hour >= 5.6 && hour < 20;
  const az = day ? Math.PI * (0.5 - (hour - 6.5) / 12.2) : 0.7;      // 0.5π east, -0.5π west
  const e = Math.max(elev, 7) * Math.PI / 180;                         // keep relief readable when low
  const sun: RGB = [Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * 0.28];
  const len = Math.hypot(...sun);
  return {
    sun: [sun[0] / len, sun[1] / len, sun[2] / len],
    sunCol: mix3(a.sunCol, b.sunCol, t), amb: mix3(a.amb, b.amb, t),
    fog: mix3(a.fog, b.fog, t), zen: mix3(a.zen, b.zen, t),
    glow: a.glow + (b.glow - a.glow) * t,
  };
}
