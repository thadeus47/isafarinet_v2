"use client";
// A KES amount with its USD equivalent beside it. KES renders at once; USD
// appears when the day's rate has loaded, so a slow connection never waits.
import { useSyncExternalStore } from "react";
import { money } from "@/lib/catalog/quote";
import type { Fx } from "@/lib/catalog/fx";

let fx: Fx | null = null;
let started = false;
const subs = new Set<() => void>();

function subscribe(cb: () => void) {
  subs.add(cb);
  if (!started) {
    started = true;
    fetch("/api/fx").then((r) => (r.ok ? r.json() : null)).then((j: Fx | null) => {
      if (!j?.kesPerUsd) return;
      fx = j;
      subs.forEach((f) => f());
    }).catch(() => { /* KES alone is still a complete price */ });
  }
  return () => { subs.delete(cb); };
}

export function useFx() {
  return useSyncExternalStore(subscribe, () => fx, () => null);
}

export function usdLabel(kes: number, rate: Fx | null) {
  if (!rate) return "";
  const usd = kes / rate.kesPerUsd;
  return `US$${(usd < 100 ? Math.round(usd) : Math.round(usd / 5) * 5).toLocaleString("en-US")}`;
}

export default function Price({ kes, strong = false }: { kes: number; strong?: boolean }) {
  const rate = useFx();
  const usd = usdLabel(kes, rate);
  return (
    <>
      {strong ? <strong>{money(kes)}</strong> : money(kes)}
      {usd && <span className="usd" title={rate?.source === "live" ? `At ${rate.kesPerUsd.toFixed(1)} KES per USD, ${rate.asOf}` : "Approximate rate"}> ≈ {usd}</span>}
    </>
  );
}
