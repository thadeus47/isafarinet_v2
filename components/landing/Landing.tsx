"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { clamp, coord, elevLabel, fmt, loadWorld, NAME, ORDER, rangeName, SHORT, type RegionId, type World } from "@/lib/geo/world";
import { buildRoute, routeIds } from "@/lib/trip/route";
import { initTrip, toggleSaved, tripUrl, useSaved } from "@/lib/trip/store";
import { runtime } from "@/lib/runtime";
import { usePrefs, setMapMode } from "@/lib/prefs";
import { hubById } from "@/lib/catalog/places";
import { haversine } from "@/lib/geo/distance";
import { audio } from "@/lib/audio/engine";
import { EnterExperience, LightToggle, SoundToggle } from "@/components/chrome/Controls";
import TripPlan, { type PlanFact, type PlanStop, type StayPlan } from "@/components/landing/TripPlan";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const Scene = dynamic(() => import("@/components/map3d/Scene"), { ssr: false });

const REGIONS: { id: RegionId; area: string; days: string[] }[] = [
  { id: "coast", area: "Diani · Mombasa · Lamu", days: ["Old Town walks in Mombasa and Lamu", "Snorkelling off Diani", "Dhow trips"] },
  { id: "tsavo", area: "Voi", days: ["Tsavo East and West game drives", "Lugard Falls", "Mudanda Rock"] },
  { id: "nairobi", area: "National Park · Karen", days: ["National Park drives", "Giraffe Centre and Karen", "Food and nightlife tours"] },
  { id: "mtkenya", area: "Nanyuki", days: ["Hikes on the mountain", "Ol Pejeta visits", "Equator stops"] },
  { id: "naivasha", area: "Rift Valley", days: ["Boat rides on the lake", "Cycling Hell's Gate", "Crescent Island walks"] },
  { id: "mara", area: "Talek", days: ["Game drives", "Balloon safaris", "Maasai village visits"] },
];
// The hero's question: what you'd wake up to, not which town. Each answer is a region.
const WAKE: { id: RegionId; feel: string }[] = [
  { id: "coast", feel: "Ocean & old towns" },
  { id: "mara", feel: "Big cats & balloons" },
  { id: "tsavo", feel: "Red elephants" },
  { id: "mtkenya", feel: "Mountain air" },
  { id: "naivasha", feel: "Lakes & hippos" },
  { id: "nairobi", feel: "Giraffes & nightlife" },
];
const PAN_EXTRA = 1.04;
const isPhone = () => window.innerWidth <= 860;

export default function Landing({ plans }: { plans: Record<RegionId, StayPlan> }) {
  const root = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const regionsST = useRef<ScrollTrigger | null>(null);
  const reduceRef = useRef(false);
  const saved = useSaved();
  const [world, setWorld] = useState<World | null>(null);
  const [patchVersion, setPatchVersion] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copyLabel, setCopyLabel] = useState("Copy link");
  const [msg, setMsg] = useState<{ text: string; tone: "warn" | "ok" } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const prefs = usePrefs();
  const lite = prefs?.map === "lite";

  useEffect(() => {
    initTrip();
    // Verification hook for the screenshot harness; dev builds only.
    if (process.env.NODE_ENV !== "production") (window as unknown as { __sf: typeof runtime }).__sf = runtime;
  }, []);
  // Lite mode never fetches the terrain (PRD LITE-1); the static poster stands in.
  useEffect(() => {
    if (prefs?.map !== "3d") return;
    let live = true;
    loadWorld().then((w) => { if (live) setWorld(w); });
    return () => { live = false; };
  }, [prefs?.map]);

  useEffect(() => {
    if (!lite) return;
    // The scene is gone: bring the poster back and stop the pins waiting for it.
    runtime.glReady = false;
    document.documentElement.classList.remove("gl-ready");
    runtime.ranges.ready = true;
  }, [lite]);

  // Music follows the region on screen: the focused card, then each leg of the flight.
  useEffect(() => {
    const t = setInterval(() => {
      const ph = runtime.phase, r = runtime.route;
      audio().setBed(
        ph === "regions" && runtime.focus >= 0 ? ORDER[clamp(Math.round(runtime.focus), 0, 5)]
        : ph === "fly" && r ? r.ids[Math.min(r.ids.length - 1, Math.floor(runtime.flyU * r.ids.length))]
        : "country");
    }, 400);
    return () => clearInterval(t);
  }, []);

  // patchVersion: re-measure the route once region detail has sharpened the heights.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- patchVersion is the signal that heights changed
  const route = useMemo(() => (world ? buildRoute(world, routeIds(saved)) : null), [world, saved, patchVersion]);
  useEffect(() => { runtime.route = route; }, [route]);
  // world only exists on the client, so location is safe here.
  const link = route ? tripUrl(route.ids) : "";
  const onPatches = useCallback(() => setPatchVersion((v) => v + 1), []);

  /* ------------------------------------------------------------ layout -- */
  const measure = useCallback(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const phone = isPhone();
    const q = (s: string) => document.querySelector(s)?.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const side = phone ? 0 : q(".side")?.width ?? 0;
    const top = phone ? q(".side")?.height ?? 0 : 0;
    const status = q(".status")?.height ?? 56;
    const insp = phone ? 0 : (q(".panel--hero")?.width ?? 400) + 2.5 * rem;
    const rail = (railRef.current?.getBoundingClientRect().height ?? 300) + status + 1.5 * rem;
    const cx = (side + vw) / 2 - vw / 2;
    runtime.slots = phone ? {
      panel: { x: 0, y: (top + vh * 0.52) / 2 - vh / 2, aw: vw, ah: vh * 0.52 - top },
      rail: { x: 0, y: (top + vh - rail) / 2 - vh / 2, aw: vw, ah: vh - rail - top },
      center: { x: 0, y: (top + vh - status) / 2 - vh / 2, aw: vw, ah: vh - status - top },
    } : {
      panel: { x: (side + vw - insp) / 2 - vw / 2, y: (vh - status) / 2 - vh / 2, aw: vw - side - insp, ah: vh - status },
      rail: { x: cx, y: (vh - rail) / 2 - vh / 2, aw: vw - side, ah: vh - rail },
      center: { x: cx, y: (vh - status) / 2 - vh / 2, aw: vw - side, ah: vh - status },
    };
    runtime.railCards = Array.from(document.querySelectorAll<HTMLElement>(".region"));
    runtime.sideButtons = Array.from(document.querySelectorAll<HTMLElement>("[data-go]"));
    window.dispatchEvent(new Event("sc:layout"));
  }, []);

  /* ------------------------------------------------------- choreography -- */
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add({ motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
      // Lite has no live map to choreograph, so it scrolls like reduced motion.
      const motion = !!ctx.conditions?.motion && !lite;
      reduceRef.current = !motion;
      const vh = () => window.innerHeight;
      const sections = { arrive: "#a-arrive", why: "#a-why", regions: "#a-regions", pause: "#a-pause", fly: "#a-fly", close: "#notify" } as const;
      for (const [k, s] of Object.entries(sections)) runtime.sections[k as keyof typeof sections] = document.querySelector<HTMLElement>(s)!;

      // Flow sections: one rise-in, fired once. Content that re-hides on the way back up is a defect.
      gsap.utils.toArray<HTMLElement>("[data-in]").forEach((el) => {
        gsap.from(el.children, {
          opacity: 0, y: motion ? 14 : 0, duration: motion ? 0.62 : 0.22, stagger: 0.06, ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        });
      });
      // The one real figure on the page: Mt Kenya's published summit height.
      const peak = document.querySelector<HTMLElement>("[data-count]");
      if (peak) {
        const n = { v: 0 }, to = Number(peak.dataset.count);
        if (!motion) peak.textContent = fmt(to);
        else gsap.to(n, {
          v: to, duration: 1.4, ease: "power3.out",
          scrollTrigger: { trigger: peak, start: "top 85%", once: true },
          onUpdate: () => { peak.textContent = fmt(n.v); },
        });
      }

      if (!motion) {
        runtime.ranges.ready = true;
        return;
      }

      // 1 · arrival holds briefly while the country drifts.
      const arrive = ScrollTrigger.create({ trigger: "#a-arrive", start: "top top", end: () => `+=${vh() * 0.35}`, pin: true });

      // 3 · the region rail: vertical scroll, lateral travel.
      const rail = railRef.current!;
      const travel = () => (rail.scrollWidth - window.innerWidth) * PAN_EXTRA;
      const pan = gsap.to(rail, {
        x: () => -travel(), ease: "none",
        scrollTrigger: { trigger: "#a-regions", start: "top top", end: () => `+=${vh() * 2.9}`, pin: true, scrub: true, invalidateOnRefresh: true },
      });
      regionsST.current = pan.scrollTrigger!;
      // Cards settle in sequence as they arrive, like a drawer being pulled.
      gsap.utils.toArray<HTMLElement>(".region, .rail__tail").forEach((card) => {
        gsap.fromTo(card, { opacity: 0.55, y: 10 }, {
          opacity: 1, y: 0, ease: "power2.out",
          scrollTrigger: { trigger: card, containerAnimation: pan, start: "left 96%", end: "left 70%", scrub: true },
        });
      });

      // 5 · the peak: the longest hold on the page.
      const fly = ScrollTrigger.create({ trigger: "#a-fly", start: "top top", end: () => `+=${vh() * 4.4}`, pin: true });
      gsap.timeline({ scrollTrigger: { trigger: "#a-fly", start: "top top", end: () => `+=${vh() * 4.4}`, scrub: true } })
        .fromTo(".hud", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.05, ease: "power2.out" }, 0.02)
        .to(".hud", { opacity: 0, duration: 0.05, ease: "power1.in" }, 0.93)
        .set({}, {}, 1);

      // 6 · the trip card wipes up into place: a change of state, not an entrance.
      gsap.fromTo(".trip", { clipPath: "inset(100% 0% 0% 0%)" }, {
        clipPath: "inset(0% 0% 0% 0%)", ease: "none",
        scrollTrigger: { trigger: ".trip", start: "top 96%", end: "top 55%", scrub: true },
      });

      const publish = () => {
        runtime.ranges = { arriveEnd: arrive.end, regionsStart: pan.scrollTrigger!.start, regionsEnd: pan.scrollTrigger!.end, flyStart: fly.start, flyEnd: fly.end, ready: true };
        measure();
      };
      ScrollTrigger.addEventListener("refresh", publish);
      publish();
      return () => ScrollTrigger.removeEventListener("refresh", publish);
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [lite], revertOnUpdate: true });

  useEffect(() => {
    measure();
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    document.fonts?.ready.then(() => { ScrollTrigger.refresh(); measure(); });
    const move = (e: PointerEvent) => {
      const t = e.target as Element | null;
      runtime.mouse.on = !t?.closest?.(".panel, .region, .side, .status, .trip, .signup, .rail__lead, .rail__tail, .pin, .hud, .colophon, .pause");
      runtime.mouse.x = e.clientX; runtime.mouse.y = e.clientY;
    };
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (e.pointerType !== "mouse" && !t?.closest?.("button, a, input, label")) {
        runtime.mouse = { x: e.clientX, y: e.clientY, on: true, tap: performance.now() };
      }
    };
    const leave = () => { runtime.mouse.on = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("keydown", esc);
    };
  }, [measure]);

  /* -------------------------------------------------------- navigation -- */
  const goRegion = useCallback((id: RegionId, smooth = true) => {
    setMenuOpen(false);
    const i = ORDER.indexOf(id);
    const card = runtime.railCards[i];
    if (!card) return;
    if (reduceRef.current) {
      document.querySelector("#a-regions")?.scrollIntoView({ block: "center" });
      card.scrollIntoView({ inline: "center", block: "nearest" });
      return;
    }
    const st = regionsST.current, rail = railRef.current;
    if (!st || !rail) return;
    const c0 = card.offsetLeft + card.offsetWidth / 2;
    const p = clamp((c0 - (window.innerWidth / 2 + runtime.slots.rail.x)) / Math.max((rail.scrollWidth - window.innerWidth) * PAN_EXTRA, 1));
    // A couple of pixels inside the act, so the first card is never read as the act before.
    window.scrollTo({ top: Math.max(st.start + 2, st.start + p * (st.end - st.start)), behavior: smooth ? "smooth" : "auto" });
  }, []);

  // Straight from the hero to the visitor's own route: the peak of the page, without the scroll.
  const flyNow = useCallback(() => {
    const r = runtime.ranges;
    if (!reduceRef.current && !lite && r.ready && r.flyStart > 0) window.scrollTo({ top: r.flyStart + (r.flyEnd - r.flyStart) * 0.05, behavior: "smooth" }); // past the HUD fade-in
    else document.getElementById("notify")?.scrollIntoView({ behavior: reduceRef.current ? "auto" : "smooth" });
  }, [lite]);

  /* --------------------------------------------------------------- form -- */
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const v = String(new FormData(f).get("contact") || "").trim();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || /^\+?[\d\s-]{9,16}$/.test(v);
    setInvalid(!ok);
    if (!ok) { setMsg({ tone: "warn", text: "Enter an email address or a WhatsApp number with its country code." }); f.contact.focus(); return; }
    if (!f.consent.checked) { setMsg({ tone: "warn", text: "Tick the box so we are allowed to contact you." }); f.consent.focus(); return; }
    const endpoint = process.env.NEXT_PUBLIC_SIGNUP_ENDPOINT;
    if (!endpoint) {
      setMsg({ tone: "warn", text: "Not sent: sign-ups are not connected yet, so nothing has left this page. Your trip link above still works." });
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contact: v, consent: true, regions: [...saved] }) });
      if (!r.ok) throw new Error(String(r.status));
      setMsg({ tone: "ok", text: `Thanks. We'll tell you when ${saved.size ? [...saved].map((id) => NAME[id]).join(", ") : "the first region"} opens.` });
    } catch {
      setMsg({ tone: "warn", text: "That did not go through. Please try again in a minute." });
    } finally { setBusy(false); }
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setCopyLabel("Copied"); }
    catch { (document.getElementById("tripUrl") as HTMLInputElement | null)?.select(); setCopyLabel("Press Ctrl+C"); }
    setTimeout(() => setCopyLabel("Copy link"), 1800);
  }

  /* ------------------------------------------------------------ profile -- */
  const profile = useMemo(() => {
    if (!route) return null;
    const S = route.samples, L = route.length;
    const top = Math.max(route.high.h, 2600) * 1.06;
    const step = Math.max(1, Math.floor(S.length / 300));
    let d = "";
    for (let i = 0; i < S.length; i += step) d += `${i ? "L" : "M"}${(S[i].s / L * 300).toFixed(1)} ${(35 - S[i].h / top * 32).toFixed(1)}`;
    d += `L300 ${(35 - S[S.length - 1].h / top * 32).toFixed(1)}`;
    return { d, ticks: route.stopS.map((s) => (s / L * 300).toFixed(1)) };
  }, [route]);

  const crowTotal = route ? route.crow.reduce((a, b) => a + b, 0) : 0;
  // Lite mode has no heightfield, so the trip card falls back to great-circle legs between hubs.
  const liteStops = useMemo(() => routeIds(saved).map((id, i, ids) => ({ id, km: i ? haversine(hubById(ids[i - 1])!, hubById(id)!) : 0 })), [saved]);
  // One stop list for the plan, from the terrain route when it exists, else the great-circle legs.
  const planStops: PlanStop[] = !lite && route
    ? route.stops.map((s, i) => ({ id: s.id, detail: `${s.name}, ${elevLabel(s.elev)}`, km: route.crow[i] }))
    : liteStops.map((s) => ({ id: s.id, detail: hubById(s.id)!.town, km: s.km }));
  const planCrow = !lite && route ? crowTotal : liteStops.reduce((a, b) => a + b.km, 0);
  const planFacts: PlanFact[] = [{ label: "As the crow flies", value: `${fmt(planCrow)} km` }];
  if (!lite && route) planFacts.push({ label: "Highest ground crossed", value: `${fmt(route.high.h)} m`, note: rangeName(route.high.lat, route.high.lon) });
  const pauseText = saved.size >= 2 && route ? route.ids.map((id) => NAME[id]).join("  ·  ")
    : saved.size === 1 ? `${NAME[[...saved][0]]} saved. A route needs two places, so we'll fly all six.`
    : "Nothing saved yet, so we'll fly all six.";
  const fix = (id: RegionId) => {
    if (!world) return null;
    const p = world.meta.regions[id].pin;
    return `${p.name} · ${coord(p.lat, p.lon)} · ${elevLabel(p.elev)}`;
  };
  const setEl = (k: keyof typeof runtime.el) => (el: HTMLElement | null) => { if (el) runtime.el[k] = el; };

  return (
    <div ref={root} className={lite ? "is-lite" : undefined}>
      {/* The surface. Fixed for the whole page; scroll drives its camera. */}
      <div className="surface" ref={setEl("surface")} data-sc-verify-state="init" aria-hidden="true">
        <Image className="surface__poster" src="/terrain/posters/country.jpg" alt="" fill priority sizes="100vw" unoptimized />
        {!lite && world && <Scene world={world} route={route} onPatches={onPatches} />}
      </div>
      <div className="pins">
        {ORDER.map((id) => (
          <button key={id} type="button" tabIndex={-1} className={`pin${saved.has(id) ? " is-saved" : ""}`}
            aria-label={`${NAME[id]}: show on the map`} onClick={() => goRegion(id)}
            ref={(el) => { if (el) runtime.pins.set(id, el); }}>
            <span>{NAME[id]}</span>
          </button>
        ))}
      </div>
      <div className="grain" aria-hidden="true" />

      {/* App chrome: the region index is the navigation. */}
      <nav className={`side${menuOpen ? " is-open" : ""}`} aria-label="Regions">
        <a className="side__mark" href="#top" aria-label="Safarinet, back to the top">
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M3 24 L12 11 L17 17.5 L21 12.5 L29 24 Z" fill="currentColor" /></svg>
          <span>Safarinet</span>
        </a>
        <p className="side__meta">Kenya · live 3D map</p>
        <button className="side__toggle" aria-expanded={menuOpen} aria-controls="regionIndex" onClick={() => setMenuOpen((o) => !o)}>
          Regions <span className="side__count">{saved.size} saved</span>
        </button>
        <ol className="side__list" id="regionIndex">
          {REGIONS.map((r) => (
            <li key={r.id}>
              <button data-go={r.id} className={saved.has(r.id) ? "is-saved" : ""} onClick={() => goRegion(r.id)}>
                <i aria-hidden="true" /><span>{NAME[r.id]}</span><small>{r.area}</small>
              </button>
            </li>
          ))}
        </ol>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="side__explore" href="/explore">Explore the map →</a>
        <p className="side__rule">A region opens for booking once five local operators confirm. None are open yet.</p>
      </nav>

      {/* Status bar: live telemetry, the route profile, the mode switch, the one action. */}
      <footer className="status" aria-label="Map status">
        <p className="status__read"><span className="status__k" ref={setEl("readKey")}>Centre</span> <span className="nums" ref={setEl("readElev")}>…</span> <span className="status__pos nums" ref={setEl("readPos")} /></p>
        <figure className={`status__profile${profile ? " has-route" : ""}`} ref={setEl("profile")}
          aria-label={route ? `Elevation profile of your route: ${route.ids.map((id) => SHORT[id]).join(", ")}. Highest ground ${fmt(route.high.h)} metres.` : "Route profile"}>
          <svg viewBox="0 0 300 36" preserveAspectRatio="none" aria-hidden="true">
            {profile && (<>
              <defs><clipPath id="profClip"><rect ref={(el) => { runtime.profRect = el; }} x="0" y="0" width="0" height="36" /></clipPath></defs>
              <path className="prof__plan" d={profile.d} />
              <g clipPath="url(#profClip)"><path className="prof__fill" d={`${profile.d}L300 36L0 36Z`} /><path className="prof__line" d={profile.d} /></g>
              {profile.ticks.map((x, i) => <line key={i} className="prof__tick" x1={x} x2={x} y1="31" y2="36" />)}
              <line ref={(el) => { runtime.profHead = el; }} className="prof__head" x1="0" x2="0" y1="0" y2="36" />
            </>)}
          </svg>
          <figcaption>Route profile</figcaption>
        </figure>
        <ModeSwitch lite={lite} />
        <LightToggle />
        <SoundToggle />
        <a className="status__cta" href="#notify">
          {saved.size ? <>My trip <span className="status__n nums">{saved.size}</span></> : "Notify me"}
        </a>
      </footer>

      <main id="top">
        {/* 1 · ARRIVAL. The surface is already running; this is its empty state. */}
        <section className="act act--arrive" id="a-arrive">
          <div className="panel panel--hero">
            <p className="label">Kenya · 6 launch regions</p>
            <h1 className="hero__title">See Kenya before you choose where to go.</h1>
            <p className="hero__sub">A live 3D map of the real terrain. Tap what you&apos;d wake up to, and we&apos;ll fly the route between them.</p>
            <div className="wake" role="group" aria-label="What do you want to wake up to?">
              {WAKE.map((w) => (
                <button key={w.id} type="button" className="wake__chip" aria-pressed={saved.has(w.id)} onClick={() => toggleSaved(w.id)}>
                  <i aria-hidden="true" />
                  <span className="wake__feel">{w.feel}</span>
                  <small className="wake__where">{NAME[w.id]}</small>
                </button>
              ))}
            </div>
            <div className="hero__acts">
              <button type="button" className={`btn btn--primary hero__fly${saved.size >= 2 ? " is-ready" : ""}`} onClick={flyNow}>
                {saved.size >= 2 ? `Fly my ${saved.size}-stop route →` : "Fly all six →"}
              </button>
              <EnterExperience />
            </div>
            <p className="hero__hint" aria-live="polite">
              {saved.size === 1 ? `${NAME[[...saved][0]]} is lit. Pick one more and we'll fly your own route.` : saved.size >= 2 ? "Your route is saved in this page's link." : " "}
            </p>
          </div>
        </section>

        {/* 2 · RECOGNITION. A help note while the camera tips to the horizon. */}
        <section className="act act--why" id="a-why">
          <div className="col">
            <article className="panel panel--note" data-in>
              <h2 className="note__title">You can&apos;t search for a place you can&apos;t picture.</h2>
              <p>Booking sites open with a search box. That works once you already know the town, the park, the lodge.</p>
              <p>Many of Kenya&apos;s best days out are run by local guides who still take bookings over WhatsApp. Safarinet puts them on the map, region by region, so you can find them before you know their names.</p>
              <p className="note__range"><span className="nums">0 m</span> at the Indian Ocean. <span className="nums"><span data-count="5199">0</span> m</span> on Mt Kenya. One country, one map.</p>
            </article>
          </div>
        </section>

        {/* 3 · RANGE. The map flies to whichever region is centred. */}
        <section className="act act--regions" id="a-regions">
          <div className="rail" ref={railRef}>
            <div className="rail__lead">
              <h2 className="rail__title">Six regions. Save the ones you&apos;d wake up in.</h2>
              <p>The map follows the card in the middle.</p>
            </div>
            {REGIONS.map((r) => (
              <article key={r.id} className="region" id={`r-${r.id}`} data-region={r.id} onFocus={() => !reduceRef.current && goRegion(r.id, false)}>
                <h3>{NAME[r.id]}</h3>
                <p className="region__fix nums">{fix(r.id) ?? r.area}</p>
                <ul>{r.days.map((d) => <li key={d}>{d}</li>)}</ul>
                <p className="region__state">Signing local operators</p>
                <div className="region__acts">
                  <button className="save" aria-pressed={saved.has(r.id)} onClick={() => toggleSaved(r.id)}>
                    {saved.has(r.id) ? "Saved" : "Save"}
                  </button>
                  {/* A full page load: the explore map runs its own scene. */}
                  <a className="region__explore" href={`/explore/${r.id}`}>Explore {SHORT[r.id]} →</a>
                </div>
              </article>
            ))}
            <div className="rail__tail"><p>Saved places stay lit on the map. Keep going and it flies the route between them.</p></div>
          </div>
        </section>

        {/* 4 · PAUSE. Authored silence: a high, still camera and a short list. */}
        <section className="act act--pause" id="a-pause">
          <div className="col col--pause">
            <div className="pause" data-in>
              <h2 className="pause__title">Your Kenya, so far.</h2>
              <p className="pause__list">{pauseText}</p>
            </div>
          </div>
        </section>

        {/* 5 · PEAK. The camera flies the visitor's own route over the terrain. Not in lite mode. */}
        <section className="act act--fly" id="a-fly" hidden={lite}>
          <div className="hud">
            <p className="label">Flying your route</p>
            <p className="hud__leg" ref={setEl("hudLeg")}>{route ? `${SHORT[route.ids[0]]} → ${SHORT[route.ids[1]]}` : ""}</p>
            <p className="hud__read nums"><span ref={setEl("hudKm")}>0</span> km flown · ground <span ref={setEl("hudGround")}>0</span> m</p>
          </div>
        </section>

        {/* 6 · RESOLVE. The trip, a link to keep, a field to fill. */}
        <section className="act act--close" id="notify">
          <div className="col col--close">
            <TripPlan stops={planStops} plans={plans} link={link} crowKm={planCrow} facts={planFacts} />

            <form className="signup" method="post" action="#" noValidate onSubmit={submit}>
              <h2 className="signup__title">Keep it</h2>
              <div className="trip__link">
                <label htmlFor="tripUrl">Your trip link opens this map with the same route.</label>
                <div className="field field--row">
                  <input id="tripUrl" type="text" readOnly value={link} />
                  <button type="button" className="btn btn--ghost" onClick={copyLink}>{copyLabel}</button>
                </div>
              </div>
              <label htmlFor="contact" className="signup__ask">Notify me when these regions open. Email or WhatsApp number:</label>
              <div className="field field--row">
                <input id="contact" name="contact" type="text" inputMode="email" autoComplete="email" placeholder="you@example.com or +254 7…" aria-invalid={invalid} required />
                <button type="submit" className="btn btn--primary" disabled={busy}>Notify me</button>
              </div>
              <label className="consent"><input type="checkbox" name="consent" required /> Safarinet may contact me about the launch of the regions I saved. Nothing else, and I can opt out at any time.</label>
              <p className={`signup__msg${msg ? ` is-${msg.tone}` : ""}`} role="status">{msg?.text}</p>
            </form>

            <footer className="colophon">
              <p><strong>Safarinet</strong> is in development. No bookings, payments or partner listings are live yet.</p>
              <p>Imagery: <a href="https://s2maps.eu" rel="noopener">Sentinel-2 cloudless 2016</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0. Elevation: <a href="https://registry.opendata.aws/terrain-tiles/" rel="noopener">Terrain Tiles</a> (SRTM, GMTED2010, ETOPO1). Border: Natural Earth. Mt Kenya&apos;s summit height is the published 5,199 m; the terrain model is coarser and reads lower.</p>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}

/** Relief on or off, or the lite map (PRD LITE-2), which also stops loading the terrain. */
function ModeSwitch({ lite }: { lite: boolean }) {
  const [flat, setFlat] = useState(false);
  const set = (f: boolean) => { setFlat(f); runtime.exagTarget = f ? 0.04 : 2.6; if (lite) setMapMode("3d"); };
  return (
    <div className="status__mode" role="group" aria-label="Map mode">
      <button aria-pressed={!lite && !flat} onClick={() => set(false)}>3D</button>
      <button aria-pressed={!lite && flat} onClick={() => set(true)}>Flat</button>
      <button aria-pressed={lite} onClick={() => setMapMode("lite")} title="A light map that uses less data">Lite</button>
    </div>
  );
}
