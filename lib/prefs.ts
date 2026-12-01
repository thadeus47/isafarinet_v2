// Per-visitor choices that outlive a page: map mode, lighting and sound.
// Stored in localStorage when it is available; every read and write survives
// a browser that blocks it, and the page works the same without it.
import { useSyncExternalStore } from "react";
import { runtime } from "@/lib/runtime";
import { LIGHT_MODES, type LightMode } from "@/lib/sky";

export type MapMode = "3d" | "lite";
type Prefs = { map: MapMode; mapChosen: boolean; liteReason: string; light: LightMode; sound: boolean };

const KEY = "sf:prefs";
const subs = new Set<() => void>();
let prefs: Prefs | null = null;

function read(): Partial<Prefs> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>; } catch { return {}; }
}
function write(p: Prefs) {
  try { localStorage.setItem(KEY, JSON.stringify({ map: p.mapChosen ? p.map : undefined, light: p.light, sound: p.sound })); } catch { /* not remembered, still applied */ }
}

/** Why this device should start on the lite map, or "" when 3D is fine (PRD LITE-1). */
export function liteReason(): string {
  const n = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
  if (n.connection?.saveData) return "Data saver is on";
  if (["slow-2g", "2g", "3g"].includes(n.connection?.effectiveType ?? "")) return "Your connection looks slow";
  if (n.deviceMemory && n.deviceMemory <= 2) return "This device is short on memory";
  try {
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) return "This browser cannot draw the 3D map";
  } catch { return "This browser cannot draw the 3D map"; }
  return "";
}

function load(): Prefs {
  if (prefs) return prefs;
  const s = read();
  const reason = liteReason();
  const map: MapMode = s.map === "3d" || s.map === "lite" ? s.map : reason ? "lite" : "3d";
  prefs = {
    map, mapChosen: s.map === "3d" || s.map === "lite", liteReason: reason,
    light: LIGHT_MODES.includes(s.light as LightMode) ? s.light as LightMode : "now",
    sound: s.sound === true,
  };
  runtime.light = prefs.light;
  return prefs;
}

function set(patch: Partial<Prefs>) {
  prefs = { ...load(), ...patch };
  runtime.light = prefs.light;
  write(prefs);
  subs.forEach((f) => f());
}

const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; };

/** null until the client has read the device; render nothing map-specific before that. */
export const usePrefs = () => useSyncExternalStore(subscribe, load, () => null);
export const setMapMode = (map: MapMode) => set({ map, mapChosen: true });
export const setLight = (light: LightMode) => set({ light });
export const setSoundPref = (sound: boolean) => set({ sound });
