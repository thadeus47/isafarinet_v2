"use client";
// Phone hub view: the destination cards scroll sideways, and the card snapped
// in front leads the map (ExploreMap listens for "sf:peek" and glides there).
// Tapping a place on the map sends "sf:pick" back, which brings its card in front.
import { useEffect, useRef, useState } from "react";

const STRIP_Q = "(max-width: 860px)";

export default function DestStrip({ hub, count, children }: { hub: string; count: number; children: React.ReactNode }) {
  const ol = useRef<HTMLOListElement>(null);
  const [cur, setCur] = useState(0);

  useEffect(() => {
    const el = ol.current;
    if (!el) return;
    const strip = matchMedia(STRIP_Q);
    const cards = () => [...el.querySelectorAll<HTMLAnchorElement>(":scope > li > a[data-hl]")];
    // Nothing leads until the visitor moves the strip, so the hub view arrives framed as a whole.
    let last = -1, raf = 0;
    const lead = (i: number) => {
      const cs = cards();
      if (!cs[i]) return;
      last = i;
      setCur(i);
      cs.forEach((a, j) => a.classList.toggle("is-cur", j === i));
      window.dispatchEvent(new CustomEvent("sf:peek", { detail: { hub, slug: cs[i].dataset.hl } }));
    };
    // The card whose left edge sits nearest the strip's snap edge is the one in front.
    // At the end of the strip that is the last card, which can never reach the edge itself.
    const nearest = () => {
      const left = el.getBoundingClientRect().left;
      let bi = 0, bd = Infinity;
      cards().forEach((a, i) => { const d = Math.abs(a.getBoundingClientRect().left - left); if (d < bd) { bd = d; bi = i; } });
      return bi;
    };
    const read = () => {
      raf = 0;
      if (!strip.matches) return;
      const i = nearest();
      if (i !== last && !(last === -1 && i === 0)) lead(i);
    };
    const onScroll = () => { raf ||= requestAnimationFrame(read); };
    const pick = (e: Event) => {
      const slug = (e as CustomEvent<string>).detail;
      const i = cards().findIndex((a) => a.dataset.hl === slug);
      if (i < 0) return;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      cards()[i].parentElement?.scrollIntoView({ inline: "start", block: "nearest", behavior: reduce ? "auto" : "smooth" });
      // Already in front (or the first card, before any scroll): no scroll event will come.
      if (i === nearest()) lead(i);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("sf:pick", pick);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("sf:pick", pick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [hub]);

  return (
    <>
      <ol className="destlist" ref={ol}>{children}</ol>
      <p className="destlist__count nums" aria-hidden="true">{cur + 1} of {count} · swipe for more</p>
    </>
  );
}
