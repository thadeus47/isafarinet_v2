"use client";
// The explore surface: the same terrain scene as the landing, driven by taps
// instead of scroll. It lives in app/explore/layout.tsx, so moving between
// Kenya, a hub and a destination keeps the map (and its camera) alive.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { fromLabel, haversine } from "@/lib/geo/distance";
import { loadWorld, type RegionId, type World } from "@/lib/geo/world";
import { DESTINATIONS, HUBS, destBySlug, destsOf, hubById } from "@/lib/catalog/places";
import { fromPrice, isStay, KIND_LABEL, type MapListing } from "@/lib/catalog/listings";
import { mediaSrc } from "@/lib/catalog/media";
import { runtime, type Focus } from "@/lib/runtime";
import { usePrefs } from "@/lib/prefs";
import { LightToggle, MapModeToggle, SoundToggle, useBed } from "@/components/chrome/Controls";
import Price from "@/components/catalog/Price";

const Scene = dynamic(() => import("@/components/map3d/Scene"), { ssr: false });
const LiteMap = dynamic(() => import("./LiteMap"), { ssr: false });
const noop = () => {};
const isPhone = () => window.innerWidth <= 860;
const PHONE_Q = "(max-width: 860px)";
const onPhoneChange = (cb: () => void) => { const m = matchMedia(PHONE_Q); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

/** The real satellite plate under a point, as a photo stand-in until generated photos exist. */
function satStyle(world: World | null, lon: number, lat: number, kmAcross: number, wPx: number, hPx: number): CSSProperties {
  if (!world) return {};
  const m = world.meta;
  const inside = (b: { w: number; e: number; s: number; n: number }) => lon > b.w && lon < b.e && lat > b.s && lat < b.n;
  const hit = (Object.keys(m.regions) as RegionId[]).find((id) => inside(m.regions[id].box));
  // Region plate, then the sharper corridor, then the whole country (Lamu sits outside the corridor).
  const plate = hit ? { box: m.regions[hit].box, tex: [m.regions[hit].tex, m.regions[hit].tex], url: `/terrain/r-${hit}-c.jpg` }
    : inside(m.corridor) ? { box: m.corridor, tex: m.corridorTex, url: "/terrain/corridor-c.jpg" }
    : { box: m.bbox, tex: m.country.tex, url: "/terrain/country-c.jpg" };
  const { box, url } = plate, [tw, th] = plate.tex;
  // Never magnify the plate past 2.5 CSS px per texel, or it turns to mush; widen the view instead.
  const scale = Math.min((wPx / kmAcross) * ((box.e - box.w) * world.KX) / tw, 2.5);   // CSS px per texture px
  const fx = (lon - box.w) / (box.e - box.w), fy = (box.n - lat) / (box.n - box.s);
  return {
    backgroundImage: `url(${url})`,
    backgroundSize: `${(tw * scale).toFixed(0)}px ${(th * scale).toFixed(0)}px`,
    backgroundPosition: `${(wPx / 2 - fx * tw * scale).toFixed(0)}px ${(hPx / 2 - fy * th * scale).toFixed(0)}px`,
  };
}

export default function ExploreMap({ children, listings }: { children: React.ReactNode; listings: MapListing[] }) {
  const byDest = useMemo(() => {
    const m = new Map<string, MapListing[]>();
    for (const l of listings) m.set(l.dest, [...(m.get(l.dest) ?? []), l]);
    return m;
  }, [listings]);
  const listingsAt = useCallback((slug: string) => byDest.get(slug) ?? [], [byDest]);
  const params = useParams<{ hub?: string; dest?: string }>();
  const router = useRouter();
  const hub = params.hub ? hubById(params.hub) : undefined;
  const dest = params.dest ? destBySlug(params.dest) : undefined;
  const [world, setWorld] = useState<World | null>(null);
  const phone = useSyncExternalStore(onPhoneChange, () => matchMedia(PHONE_Q).matches, () => false);
  const dwell = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cards = useRef(new Map<string, { key: string; el: HTMLElement; dx: number; dy: number; w: number; h: number }>());
  // Marker and chip sizes, kept by a ResizeObserver. The frame loop reads these instead of
  // offsetWidth, which would force a synchronous layout per element on every frame.
  const sizes = useRef(new WeakMap<Element, { w: number; h: number }>());
  const ro = useRef<ResizeObserver | null>(null);
  const watch = useCallback((el: HTMLElement) => {
    ro.current ??= new ResizeObserver((es) => {
      for (const e of es) { const b = e.borderBoxSize[0]; sizes.current.set(e.target, { w: b.inlineSize, h: b.blockSize }); }
    });
    ro.current.observe(el);
  }, []);
  const unwatch = useCallback((el: HTMLElement | undefined) => { if (el) ro.current?.unobserve(el); }, []);
  const sizeOf = useCallback((el: Element) => sizes.current.get(el) ?? { w: 0, h: 0 }, []);
  useEffect(() => () => ro.current?.disconnect(), []);

  // Phone hub view: the destination card in front of the strip (DestStrip) leads the map.
  const [peek, setPeek] = useState<{ hub: string; slug: string } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setPeek((e as CustomEvent<{ hub: string; slug?: string }>).detail.slug ? (e as CustomEvent).detail : null);
    window.addEventListener("sf:peek", on);
    return () => window.removeEventListener("sf:peek", on);
  }, []);
  const peekDest = hub && !dest && peek?.hub === hub.id ? destBySlug(peek.slug) : undefined;

  const prefs = usePrefs();
  const mapMode = prefs?.map ?? null;
  useBed(dest ? dest.region : hub ? hub.region : "country");

  useEffect(() => {
    runtime.mode = "explore";
    runtime.ranges.ready = true;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __sf: typeof runtime }).__sf = runtime;
    return () => { runtime.mode = "scroll"; runtime.onProject = null; };
  }, []);
  // The terrain is only fetched for the 3D map; lite mode never downloads it.
  useEffect(() => {
    if (mapMode === "lite") { runtime.glReady = false; document.documentElement.classList.remove("gl-ready"); }
    if (mapMode !== "3d") return;
    let live = true;
    loadWorld().then((w) => { if (live) setWorld(w); });
    return () => { live = false; };
  }, [mapMode]);

  /* ------------------------------------------------------------ layout -- */
  const measure = useCallback(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const ph = isPhone();
    const bar = document.querySelector(".xbar")?.getBoundingClientRect().height ?? 56;
    // Pages kept alive by Activity are display:none, so take the panel that has a size.
    const panel = [...document.querySelectorAll<HTMLElement>(".xpanel")].map((el) => el.getBoundingClientRect()).find((r) => r.width > 0);
    runtime.slots.center = { x: 0, y: bar / 2, aw: vw, ah: vh - bar };
    if (!panel) { runtime.slots.panel = runtime.slots.center; return; }
    if (ph) {
      // Bottom sheet: frame the map in the space above it.
      const top = Math.max(panel.top, vh * 0.45);
      runtime.slots.panel = { x: 0, y: (bar + top) / 2 - vh / 2, aw: vw, ah: top - bar };
    } else if (panel.left < vw / 2) {
      // Card on the left: frame the map to its right.
      const l = panel.right + 16;
      runtime.slots.panel = { x: (l + vw) / 2 - vw / 2, y: bar / 2, aw: vw - l, ah: vh - bar };
    } else {
      const r = panel.left - 16;
      runtime.slots.panel = { x: r / 2 - vw / 2, y: bar / 2, aw: r, ah: vh - bar };
    }
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, dest?.slug, hub?.id]);

  /* ------------------------------------------------------------- focus -- */
  useEffect(() => {
    let f: Focus = { kind: "country" };
    if (dest) {
      const ls = listingsAt(dest.slug);
      f = { kind: "dest", lon: dest.lon, lat: dest.lat, pts: ls, head: hubById(dest.hub)?.head ?? 0 };
    } else if (hub && peekDest && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      f = { kind: "hub", lon: peekDest.lon, lat: peekDest.lat, pts: [peekDest], head: hub.head, quick: true };
    } else if (hub) {
      const ds = destsOf(hub.id);
      const pts = [hub, ...ds];
      const lon = pts.reduce((a, p) => a + p.lon, 0) / pts.length, lat = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
      f = { kind: "hub", lon, lat, pts, head: hub.head };
    }
    measure();
    runtime.explore.focus = f;
    runtime.explore.seq++;
  }, [hub, dest, peekDest, measure, listingsAt]);

  /* ----------------------------------------------- hover, highlight, lean -- */
  useEffect(() => {
    const over = (e: Event) => {
      const t = (e.target as Element | null)?.closest?.("[data-hl]");
      const key = t?.getAttribute("data-hl") ?? null;
      document.querySelectorAll(".is-hl").forEach((el) => { if (el.getAttribute("data-hl") !== key) el.classList.remove("is-hl"); });
      if (key) document.querySelectorAll(`[data-hl="${key}"]`).forEach((el) => el.classList.add("is-hl"));
    };
    const move = (e: PointerEvent) => {
      const t = e.target as Element | null;
      runtime.mouse.on = e.pointerType === "mouse" && !t?.closest?.(".xpanel, .xbar, .xmark, .xcard");
      runtime.mouse.x = e.clientX; runtime.mouse.y = e.clientY;
    };
    window.addEventListener("pointerover", over);
    window.addEventListener("focusin", over);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointerover", over); window.removeEventListener("focusin", over);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  // Hover is a shortcut, never the only path (PRD MAP-4): rest on a hub and the map flies in.
  const hoverHub = (href: string) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (dwell.current) clearTimeout(dwell.current);
    dwell.current = setTimeout(() => router.push(href), 420);
  };
  const leaveHub = () => { if (dwell.current) clearTimeout(dwell.current); };
  useEffect(() => () => { if (dwell.current) clearTimeout(dwell.current); }, []);

  // Destination view: ← and → step to the neighbouring places around the same town.
  useEffect(() => {
    if (!dest) return;
    const sibs = destsOf(dest.hub), at = sibs.findIndex((d) => d.slug === dest.slug);
    if (sibs.length < 2) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const d = sibs[(at + step + sibs.length) % sibs.length];
      router.push(`/explore/${d.hub}/${d.slug}`);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dest, router]);

  /* ------------------------------------ map chips: keep them off each other -- */
  useEffect(() => {
    runtime.onProject = () => {
      const list = [...cards.current.values()].map((c) => ({ c, m: runtime.markers.get(c.key) })).filter((x) => x.m?.vis);
      const hubPills = [...runtime.markers].filter(([k, m]) => k.startsWith("hub-") && m.vis).map(([, m]) => m);
      if (!list.length) {
        // Country view: coast towns sit a few km apart, so nudge their pills apart vertically.
        const bx = hubPills.map((m) => ({ m, x: m.x, y: m.y, ...sizeOf(m.el), dy: 0 }));
        for (let pass = 0; pass < 10; pass++) for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
          const a = bx[i], b = bx[j];
          if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) <= 0) continue;
          const oy = Math.min(a.y + a.dy + a.h, b.y + b.dy + b.h) - Math.max(a.y + a.dy, b.y + b.dy) + 3;
          if (oy <= 0) continue;
          const s = a.y + a.dy < b.y + b.dy ? -1 : 1;
          a.dy += s * oy / 2; b.dy -= s * oy / 2;
        }
        for (const b of bx) b.m.el.style.translate = b.dy ? `0 ${b.dy.toFixed(1)}px` : "";
        return;
      }
      // Hub view: a place pin sitting on the town's label hides the label, leaving the town's dot.
      for (const m of hubPills) {
        m.el.style.translate = "";
        const bare = m.el.classList.contains("is-bare"), sz = sizeOf(m.el);
        if (!bare && sz.w) m.el.dataset.fw = String(sz.w);
        const w = +(m.el.dataset.fw ?? 0), h = sz.h, x = m.x - 11, y = m.y - 15;
        const hit = list.some(({ m: p }) => p!.x > x + 22 && p!.x < x + w + 6 && p!.y > y - 6 && p!.y < y + h + 6);
        if (hit !== bare) m.el.classList.toggle("is-bare", hit);
      }
      const G = 12, PAD = 8, PIN = 9;
      const vw = window.innerWidth, vh = window.innerHeight;
      // Chips never park under the side panel or the top bar.
      const slot = runtime.slots.panel;
      const L = Math.max(12, vw / 2 + slot.x - slot.aw / 2 + 4), T = 64;
      for (const { c } of list) ({ w: c.w, h: c.h } = sizeOf(c.el));
      // Start centred above the pin; flip below when it would hit the top bar.
      const place = (below: boolean[]) => list.map(({ c, m }, i) => {
        const b = below[i] || m!.y - G - c.h < T;
        return { x: m!.x - c.w / 2, y: b ? m!.y + G : m!.y - G - c.h, w: c.w, h: c.h };
      });
      let boxes = place(list.map(() => false));
      const push = (a: typeof boxes[number], b: { x: number; y: number; w: number; h: number }, share: number) => {
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + PAD;
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + PAD;
        if (ox <= 0 || oy <= 0) return;
        // Move along the cheaper axis; share is how much of the move b takes.
        if (ox < oy) { const s = a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1; a.x += s * ox * (1 - share); b.x -= s * ox * share; }
        else { const s = a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1; a.y += s * oy * (1 - share); b.y -= s * oy * share; }
      };
      const pins = list.map(({ m }) => ({ x: m!.x - PIN, y: m!.y - PIN, w: PIN * 2, h: PIN * 2 }));
      // The hub's own labelled pill is an obstacle too (its CSS margin puts it up and left of the point).
      for (const [k, m] of runtime.markers) {
        const sz = sizeOf(m.el);
        if (k.startsWith("hub-") && m.vis && sz.w) pins.push({ x: m.x - 11, y: m.y - 15, ...sz });
      }
      const hits = (a: typeof boxes[number], b: { x: number; y: number; w: number; h: number }) =>
        a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      const relax = () => {
        for (let pass = 0; pass < 16; pass++) {
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) push(boxes[i], boxes[j], 0.5);
            // Pins stay put: a chip that covers any pin moves off it.
            for (const p of pins) push(boxes[i], p, 0);
          }
          for (const b of boxes) {
            b.x = Math.min(Math.max(b.x, L), vw - b.w - 12);
            b.y = Math.min(Math.max(b.y, T), vh - b.h - 12);
          }
        }
      };
      relax();
      // Tight clusters can jam above their pins. Send the lower chip of any pair
      // still touching below its pin (the upper one, if that is already below), and settle again.
      const flip = list.map(() => false);
      for (let round = 0; round < 4; round++) {
        let changed = false;
        // A chip wedged onto another place's pin goes below its own.
        for (let i = 0; i < boxes.length; i++) {
          if (!flip[i] && pins.some((p) => hits(boxes[i], p))) { flip[i] = true; changed = true; }
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          if (!hits(boxes[i], boxes[j])) continue;
          const [lo, hi] = list[i].m!.y > list[j].m!.y ? [i, j] : [j, i];
          const k = !flip[lo] ? lo : !flip[hi] ? hi : -1;
          if (k > -1) { flip[k] = true; changed = true; }
        }
        if (!changed) break;
        boxes = place(flip); relax();
      }
      for (const [i, { c, m }] of list.entries()) {
        const bx = boxes[i];
        const tx = bx.x - m!.x, ty = bx.y - m!.y;
        c.dx += (tx - c.dx) * 0.2; c.dy += (ty - c.dy) * 0.2;
        c.el.style.transform = `translate3d(${c.dx.toFixed(1)}px, ${c.dy.toFixed(1)}px, 0)`;
        // Open the photo downward when there is no room for it above the chip.
        c.el.classList.toggle("is-low", m!.y + c.dy < 64 + 190);
        // Leader line from the pin to the nearest point on the chip's edge.
        const lead = c.el.previousElementSibling as HTMLElement | null;
        if (lead) {
          const ax = Math.min(Math.max(0, c.dx + 10), c.dx + c.w - 10);
          const ay = Math.min(Math.max(0, c.dy), c.dy + c.h);
          const len = Math.hypot(ax, ay);
          lead.style.width = `${len.toFixed(1)}px`;
          lead.style.transform = `rotate(${Math.atan2(ay, ax)}rad)`;
          lead.style.opacity = len < 6 ? "0" : "";
        }
      }
    };
    return () => { runtime.onProject = null; };
  }, [sizeOf]);

  /* ----------------------------------------------------------- markers -- */
  const mark = (key: string, lon: number, lat: number, lift = 0.4) => (el: HTMLElement | null) => {
    if (el) { runtime.markers.set(key, { el, lon, lat, lift, x: 0, y: 0, vis: false }); watch(el); }
    else { unwatch(runtime.markers.get(key)?.el); runtime.markers.delete(key); }
  };
  const cardRef = (key: string) => (el: HTMLElement | null) => {
    if (el) { cards.current.set(key, { key, el, dx: -60, dy: -54, w: 0, h: 0 }); watch(el); }
    else { unwatch(cards.current.get(key)?.el); cards.current.delete(key); }
  };

  const hubDests = useMemo(() => (hub ? destsOf(hub.id) : []), [hub]);
  const destListings = useMemo(() => (dest ? listingsAt(dest.slug) : []), [dest, listingsAt]);
  const level = dest ? "dest" : hub ? "hub" : "country";

  return (
    <div className={`explore is-${level}${peekDest ? " has-peek" : ""}`}>
      <div className="surface" ref={(el) => { if (el) runtime.el.surface = el; }} aria-hidden={mapMode !== "lite"}>
        {mapMode === "3d" && (<>
          {/* eslint-disable-next-line @next/next/no-img-element -- poster swaps out for the live map */}
          <img className="surface__poster" src="/terrain/posters/country.jpg" alt="" />
          {world && <Scene world={world} route={null} onPatches={noop} />}
        </>)}
        {mapMode === "lite" && <LiteMap reason={prefs?.mapChosen ? "" : prefs?.liteReason ?? ""} />}
      </div>
      <div className="grain" aria-hidden="true" />

      <header className="xbar">
        {/* A full page load: the landing runs its own scene, and a kept-alive map would keep rendering. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="xbar__mark" href="/" aria-label="Safarinet home">
          <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M3 24 L12 11 L17 17.5 L21 12.5 L29 24 Z" fill="currentColor" /></svg>
          <span>Safarinet</span>
        </a>
        <nav className="xbar__crumbs" aria-label="Where you are">
          <ol>
            <li><Link href="/explore" aria-current={level === "country" ? "page" : undefined}>Kenya</Link></li>
            {hub && <li><Link href={`/explore/${hub.id}`} aria-current={level === "hub" ? "page" : undefined}>{hub.town}</Link></li>}
            {dest && <li><span aria-current="page">{dest.name}</span></li>}
          </ol>
        </nav>
        <p className="xbar__note">Sample listings · test payments only</p>
        <div className="xbar__ctl">
          <LightToggle />
          <MapModeToggle />
          <SoundToggle />
        </div>
      </header>

      {/* Ground-pinned markers. Each is a real link, positioned by the frame loop. */}
      <div className="xmarks">
        {HUBS.map((h) => {
          const active = hub?.id === h.id;
          if (dest && !active) return null;
          return (
            <Link key={`hub-${h.id}`} href={`/explore/${h.id}`} ref={mark(`hub-${h.id}`, h.lon, h.lat)}
              className={`xmark xmark--hub${active ? " is-active" : ""}${hub && !active ? " is-quiet" : ""}`}
              onPointerEnter={!active ? hoverHub(`/explore/${h.id}`) : undefined} onPointerLeave={leaveHub}
              aria-label={`${h.town}, ${h.name}: fly in`}>
              <i aria-hidden="true" /><span>{h.town}</span>{!hub && <small>{h.name}</small>}
            </Link>
          );
        })}

        {hub && !dest && hubDests.map((d, i) => {
          const ls = listingsAt(d.slug);
          const src = mediaSrc(`dest-${d.slug}`);
          const km = haversine(hub, d);
          return (
            <div key={`${hub.id}-${d.slug}`} className={`xmark xmark--dest${peekDest?.slug === d.slug ? " is-cur" : ""}`} ref={mark(d.slug, d.lon, d.lat, 0.3)} style={{ "--i": i } as CSSProperties}>
              <i aria-hidden="true" />
              {!phone && <span className="xlead" aria-hidden="true" />}
              {!phone && (
                // A compact chip sits on the map; the photo peeks out above it on hover or focus.
                <Link href={`/explore/${hub.id}/${d.slug}`} className="xcard" ref={cardRef(d.slug)} data-hl={d.slug}>
                  <span className="xcard__peek" aria-hidden="true">
                    <span className="xcard__photo" style={src ? undefined : satStyle(world, d.lon, d.lat, 9, 232, 124)}>
                      {src
                        // eslint-disable-next-line @next/next/no-img-element -- small fixed-size card thumbnails
                        ? <img src={src} alt="" loading="lazy" />
                        : <em>{world ? "Satellite view" : "Photo pending"}</em>}
                    </span>
                    <span className="xcard__meta nums">{fromLabel(km, hub.town)}<br />from <Price kes={fromPrice(ls)} /> <small>sample</small></span>
                  </span>
                  <span className="xcard__body">
                    <strong>{d.name}</strong>
                    <span className="xcard__price nums">from <Price kes={fromPrice(ls)} /></span>
                  </span>
                </Link>
              )}
              {/* First tap brings the place's card in front; a tap on the place already in front opens it. */}
              {phone && (
                <Link href={`/explore/${hub.id}/${d.slug}`} className="xmark__label" data-hl={d.slug}
                  aria-current={peekDest?.slug === d.slug ? "true" : undefined}
                  onClick={(e) => {
                    if (peekDest?.slug === d.slug) return;
                    e.preventDefault();
                    window.dispatchEvent(new CustomEvent("sf:pick", { detail: d.slug }));
                  }}>
                  {i + 1}. {d.name}
                </Link>
              )}
            </div>
          );
        })}

        {dest && (
          <>
            <span className="xmark xmark--here" ref={mark(`here-${dest.slug}`, dest.lon, dest.lat, 0.3)}><i aria-hidden="true" /><span>{dest.name}</span></span>
            {destsOf(dest.hub).filter((d) => d.slug !== dest.slug).map((d) => (
              <Link key={`near-${d.slug}`} href={`/explore/${d.hub}/${d.slug}`} className="xmark xmark--near" ref={mark(`near-${d.slug}`, d.lon, d.lat, 0.3)}>
                <i aria-hidden="true" /><span>{d.name}</span>
              </Link>
            ))}
            {destListings.map((l, i) => (
              <a key={l.slug} href={`/listing/${l.slug}`} ref={mark(`l-${l.slug}`, l.lon, l.lat, 0.25)} data-hl={l.slug}
                className={`xmark xmark--listing is-${isStay(l.kind) ? "stay" : "exp"}`} style={{ "--i": i } as CSSProperties}
                aria-label={`${l.title}, ${KIND_LABEL[l.kind]}`}>
                <i aria-hidden="true">{isStay(l.kind) ? <StayGlyph /> : <ExpGlyph />}</i>
                <span>{l.title.split(",")[0]}</span>
              </a>
            ))}
          </>
        )}
      </div>

      {children}

      {/* Keep every destination reachable even before the map has loaded. */}
      <noscript><ul>{DESTINATIONS.map((d) => <li key={d.slug}><a href={`/explore/${d.hub}/${d.slug}`}>{d.name}</a></li>)}</ul></noscript>
    </div>
  );
}

export function StayGlyph() {
  return <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 14 L8 3 L14 14 Z M8 9 L6 14 M8 9 L10 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}
export function ExpGlyph() {
  return <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 15 V2 M4 3 H13 L11 6 L13 9 H4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}
