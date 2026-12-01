// Saved places, without an account (PRD SAVE-1). The trip lives in the URL hash
// so a shared link reopens it (SAVE-2), with localStorage as a convenience.
import { useSyncExternalStore } from "react";
import { ORDER, type RegionId } from "@/lib/geo/world";

const KEY = "safarinet.trip";
let saved: ReadonlySet<RegionId> = new Set();
const listeners = new Set<() => void>();
const EMPTY: ReadonlySet<RegionId> = new Set();

function emit() { listeners.forEach((l) => l()); }
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

function parse(list: unknown): RegionId[] {
  return Array.isArray(list) ? list.filter((id): id is RegionId => ORDER.includes(id as RegionId)) : [];
}

/** Read the trip from the link first, then from this browser. Call once on the client. */
export function initTrip() {
  const m = location.hash.match(/trip=([a-z,]+)/);
  let ids: RegionId[] = m ? parse(m[1].split(",")) : [];
  if (!m) {
    try { ids = parse(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { ids = []; }
  }
  saved = new Set(ids);
  emit();
}

function persist() {
  const ids = ORDER.filter((id) => saved.has(id));
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage blocked: the link still carries the trip */ }
  if (ids.length) history.replaceState(null, "", `#trip=${ids.join(",")}`);
  else if (location.hash) history.replaceState(null, "", location.pathname);
}

export function toggleSaved(id: RegionId) {
  const next = new Set(saved);
  if (next.has(id)) next.delete(id); else next.add(id);
  saved = next;
  persist();
  emit();
}

export function getSaved() { return saved; }

export function useSaved() {
  return useSyncExternalStore(subscribe, () => saved, () => EMPTY);
}

export function tripUrl(ids: RegionId[]) {
  return `${location.origin}${location.pathname}#trip=${ids.join(",")}`;
}
