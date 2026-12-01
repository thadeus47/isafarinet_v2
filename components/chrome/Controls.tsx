"use client";
// Small controls shared by the landing and the explore map: sound, light and
// map mode. Each one is a real button with its state in aria-pressed or its label.
import { useEffect, useSyncExternalStore } from "react";
import { audio, BED_LABEL, type Bed } from "@/lib/audio/engine";
import { setLight, setMapMode, setSoundPref, usePrefs } from "@/lib/prefs";
import { LIGHT_LABEL, LIGHT_MODES } from "@/lib/sky";

const subscribe = (cb: () => void) => audio().onChange(cb);
const snap = () => `${audio().started}|${audio().isMuted}|${audio().bed}`;
function useAudio() {
  const s = useSyncExternalStore(subscribe, snap, () => "false|false|country");
  const [started, muted, bed] = s.split("|");
  return { playing: started === "true" && muted === "false", bed: bed as Bed };
}

/** Keeps the music on the region the visitor is looking at. */
export function useBed(bed: Bed) {
  useEffect(() => { audio().setBed(bed); }, [bed]);
}

/** The landing's first tap: it starts the music, which browsers allow only after a gesture. */
export function EnterExperience() {
  const { playing } = useAudio();
  if (playing) return null;
  return (
    <button type="button" className="enter" onClick={() => { audio().start(); setSoundPref(true); }}>
      Enter experience <span aria-hidden="true">🔊</span>
    </button>
  );
}

/** Always on screen wherever the map plays music. */
export function SoundToggle({ className = "" }: { className?: string }) {
  const { playing, bed } = useAudio();
  const toggle = () => {
    const a = audio();
    if (!a.started) a.start();
    else a.setMuted(playing);
    setSoundPref(!playing);
  };
  return (
    <button type="button" className={`ctl ctl--sound ${className}`} aria-pressed={playing} onClick={toggle}
      aria-label={playing ? `Mute music: ${BED_LABEL[bed]}` : "Play music"} title={playing ? BED_LABEL[bed] : "Play music"}>
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path d="M3 8 H6 L10 4.5 V15.5 L6 12 H3 Z" fill="currentColor" />
        {playing
          ? <path d="M13 7.2 Q15 10 13 12.8 M15 5.2 Q18.4 10 15 14.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          : <path d="M13 7.5 L18 12.5 M18 7.5 L13 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
      </svg>
      <span className="ctl__text">{playing ? "Sound on" : "Sound off"}</span>
    </button>
  );
}

/** Cycles the time-of-day light. "Kenya now" follows the clock in Nairobi. */
export function LightToggle() {
  const p = usePrefs();
  if (!p || p.map === "lite") return null;
  const next = LIGHT_MODES[(LIGHT_MODES.indexOf(p.light) + 1) % LIGHT_MODES.length];
  return (
    <button type="button" className="ctl ctl--light" onClick={() => setLight(next)}
      aria-label={`Light: ${LIGHT_LABEL[p.light]}. Switch to ${LIGHT_LABEL[next]}`}>
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path d="M2 14 H18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M5.5 14 A4.5 4.5 0 0 1 14.5 14" fill="currentColor" />
        <path d="M10 3.5 V6 M3.8 6.6 L5.4 8.2 M16.2 6.6 L14.6 8.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="ctl__text">{LIGHT_LABEL[p.light]}</span>
    </button>
  );
}

/** 3D or the lite map (PRD LITE-2). Explains why lite was picked when it was automatic. */
export function MapModeToggle({ className = "" }: { className?: string }) {
  const p = usePrefs();
  if (!p) return null;
  const auto = !p.mapChosen && p.map === "lite" && p.liteReason;
  return (
    <div className={`ctl-mode ${className}`} role="group" aria-label="Map type">
      <button type="button" aria-pressed={p.map === "3d"} onClick={() => setMapMode("3d")}>3D</button>
      <button type="button" aria-pressed={p.map === "lite"} onClick={() => setMapMode("lite")}
        title={auto ? `${auto}, so the light 2D map is on.` : "A light 2D map that uses less data"}>Lite</button>
    </div>
  );
}
