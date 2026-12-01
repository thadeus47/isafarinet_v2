// The bridge between the DOM side (GSAP ScrollTrigger, layout) and the 3D side
// (the camera rig in useFrame). Both run every frame, so they share one mutable
// object instead of pushing scroll state through React renders.
import type { RegionId } from "@/lib/geo/world";
import type { Route } from "@/lib/trip/route";
import type { LightMode } from "@/lib/sky";

export type Slot = { x: number; y: number; aw: number; ah: number };
export type Phase = "arrive" | "why" | "regions" | "pause" | "fly" | "close" | "explore";

/** What the explore map is looking at. The rig frames the points and flies there. */
export type Focus =
  | { kind: "country" }
  | { kind: "hub" | "dest"; lon: number; lat: number; pts: { lon: number; lat: number }[]; head: number; quick?: boolean };
export type Marker = { el: HTMLElement; lon: number; lat: number; lift: number; x: number; y: number; vis: boolean };

export const runtime = {
  /** "scroll": the landing, camera from scroll position. "explore": camera from taps. */
  mode: "scroll" as "scroll" | "explore",
  explore: { focus: { kind: "country" } as Focus, seq: 0 },
  /** Explore mode: DOM elements pinned to the ground, placed every frame. */
  markers: new Map<string, Marker>(),
  /** Explore mode: runs after markers are placed, for layout that depends on them. */
  onProject: null as null | (() => void),
  /** Scroll positions (px) where each act's pinned travel starts and ends. */
  ranges: { arriveEnd: 0, regionsStart: 0, regionsEnd: 0, flyStart: 0, flyEnd: 0, ready: false },
  /** Where the map's focus should sit on screen, as offsets from the viewport centre. */
  slots: {
    panel: { x: 0, y: 0, aw: 1, ah: 1 },
    rail: { x: 0, y: 0, aw: 1, ah: 1 },
    center: { x: 0, y: 0, aw: 1, ah: 1 },
  } as Record<"panel" | "rail" | "center", Slot>,
  railCards: [] as HTMLElement[],
  /** Reduced motion: section elements, to pick a held view by what is on screen. */
  sections: {} as Partial<Record<Phase, HTMLElement>>,

  phase: "arrive" as Phase,
  focus: -1,
  flyU: 0,
  routeDraw: 0,

  exagTarget: 2.6,
  /** Time-of-day lighting; "now" follows the clock in Nairobi. */
  light: "now" as LightMode,
  mouse: { x: 0, y: 0, on: false, tap: 0 },
  route: null as Route | null,

  // Elements the frame loop writes into directly.
  pins: new Map<RegionId, HTMLButtonElement>(),
  el: {} as Partial<Record<"readKey" | "readElev" | "readPos" | "hudLeg" | "hudKm" | "hudGround" | "profile" | "surface", HTMLElement>>,
  profRect: null as SVGRectElement | null,
  profHead: null as SVGLineElement | null,
  sideButtons: [] as HTMLElement[],
  glReady: false,
};

export type Runtime = typeof runtime;
