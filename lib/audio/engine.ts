// Region music (PRD MAP-5). One bed per region, crossfaded as the map moves
// between them. Nothing plays until the visitor taps "Enter experience", since
// browsers block autoplaying audio, and the mute toggle suspends the context.
//
// Until licensed recordings exist, every bed is synthesised here, so the site
// ships no audio files. To use a real track, drop it in public/audio and list
// it in TRACKS; that region then plays the file instead of the synth.
import type { RegionId } from "@/lib/geo/world";

export type Bed = "country" | RegionId;

const TRACKS: Partial<Record<Bed, string>> = {
  // coast: "/audio/coast.mp3",
};

export const BED_LABEL: Record<Bed, string> = {
  country: "Wind over the highlands",
  coast: "Taarab-style oud and waves",
  tsavo: "Dry wind, hornbills",
  nairobi: "City beat",
  mtkenya: "High wind, bells",
  naivasha: "Lake water, fish eagles",
  mara: "Night crickets, soft pad",
};

type Voice = { out: GainNode; level: number; tick?: (from: number, to: number) => void; stop: () => void; idle?: number };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

class Engine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private beds = new Map<Bed, Voice>();
  private current: Bed = "country";
  private timer: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private listeners = new Set<() => void>();

  get started() { return !!this.ctx; }
  get bed() { return this.current; }
  get isMuted() { return this.muted; }
  onChange(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private emit() { this.listeners.forEach((f) => f()); }

  /** Must run inside a click or tap handler. */
  async start() {
    if (this.ctx) { await this.setMuted(false); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    await ctx.resume();
    this.master.gain.setTargetAtTime(0.8, ctx.currentTime, 0.6);
    this.muted = false;
    this.fadeTo(this.current, true);
    this.timer = setInterval(() => this.schedule(), 50);
    document.addEventListener("visibilitychange", this.onVis);
    this.emit();
  }

  private onVis = () => {
    if (!this.ctx) return;
    if (document.hidden) this.ctx.suspend();
    else if (!this.muted) this.ctx.resume();
  };

  async setMuted(m: boolean) {
    const ctx = this.ctx;
    this.muted = m;
    this.emit();
    if (!ctx) return;
    if (m) {
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => { if (this.muted) ctx.suspend(); }, 600);
    } else {
      await ctx.resume();
      this.master.gain.setTargetAtTime(0.8, ctx.currentTime, 0.4);
    }
  }

  /** Crossfade to a region's bed. Safe to call every frame; only a change does anything. */
  setBed(b: Bed) {
    if (b === this.current) return;
    this.current = b;
    this.emit();
    if (this.ctx) this.fadeTo(b, false);
  }

  private fadeTo(b: Bed, first: boolean) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    for (const [id, v] of this.beds) {
      if (id === b) continue;
      v.out.gain.cancelScheduledValues(t);
      v.out.gain.setTargetAtTime(0, t, 0.9);
    }
    let v = this.beds.get(b);
    if (!v) { v = this.make(b); this.beds.set(b, v); }
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(v.level, t, first ? 0.6 : 1.1);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const from = ctx.currentTime, to = from + 0.25;
    for (const [id, v] of this.beds) {
      if (id === this.current || v.out.gain.value > 0.002) { v.idle = undefined; v.tick?.(from, to); continue; }
      // Silent for a while: release its oscillators; it is rebuilt if the visitor flies back.
      v.idle ??= from;
      if (from - v.idle > 3) { v.stop(); v.out.disconnect(); this.beds.delete(id); }
    }
  }

  /* ----------------------------------------------------------- building blocks -- */
  private noiseSrc() {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    s.loopStart = rnd(0, 1); s.start();
    return s;
  }
  private lfo(rate: number, depth: number, target: AudioParam) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = rate; g.gain.value = depth;
    o.connect(g).connect(target); o.start();
    return o;
  }
  /** Filtered noise with a slow sweep: wind, or with a low cutoff and slow swell, waves. */
  private air(out: AudioNode, o: { type: BiquadFilterType; f: number; q: number; vol: number; swell: number; rate: number; sweep: number }) {
    const ctx = this.ctx!;
    const src = this.noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = o.type; f.frequency.value = o.f; f.Q.value = o.q; g.gain.value = o.vol;
    src.connect(f).connect(g).connect(out);
    const l1 = this.lfo(o.rate, o.vol * o.swell, g.gain);
    const l2 = this.lfo(o.rate * 0.37, o.f * o.sweep, f.frequency);
    return () => { src.stop(); l1.stop(); l2.stop(); };
  }
  private pad(out: AudioNode, notes: number[], vol: number, cutoff = 900) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "lowpass"; f.frequency.value = cutoff; g.gain.value = vol;
    f.connect(g).connect(out);
    const oscs = notes.flatMap((n) => [-6, 6].map((cents) => {
      const o = ctx.createOscillator();
      o.type = "triangle"; o.frequency.value = hz(n); o.detune.value = cents;
      o.connect(f); o.start();
      return o;
    }));
    const l = this.lfo(0.07, vol * 0.35, g.gain);
    return () => { oscs.forEach((o) => o.stop()); l.stop(); };
  }
  private env(t: number, out: AudioNode, vol: number, attack: number, decay: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(out);
    return g;
  }
  private tone(t: number, out: AudioNode, o: { f: number; f2?: number; type?: OscillatorType; vol: number; a?: number; d: number; glide?: number }) {
    const osc = this.ctx!.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide ?? o.d));
    osc.connect(this.env(t, out, o.vol, o.a ?? 0.005, o.d));
    osc.start(t); osc.stop(t + (o.a ?? 0.005) + o.d + 0.05);
  }
  private hit(t: number, out: AudioNode, o: { type: BiquadFilterType; f: number; vol: number; d: number }) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = this.noise; f.type = o.type; f.frequency.value = o.f;
    s.connect(f).connect(this.env(t, out, o.vol, 0.002, o.d));
    s.start(t, rnd(0, 1.5)); s.stop(t + o.d + 0.05);
  }
  /** A plucked string: two partials and a fast decay, close enough to an oud or a benga guitar. */
  private pluck(t: number, out: AudioNode, midi: number, vol: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.setValueAtTime(hz(midi) * 6, t); f.frequency.exponentialRampToValueAtTime(hz(midi) * 1.5, t + 0.4);
    f.connect(out);
    this.tone(t, f, { f: hz(midi), type: "triangle", vol, d: 0.9 });
    this.tone(t, f, { f: hz(midi) * 2, type: "sawtooth", vol: vol * 0.18, d: 0.25 });
  }
  /** A run of short rising calls. */
  private chirp(t: number, out: AudioNode, f: number, n: number, gap: number, rise = 1.35) {
    for (let i = 0; i < n; i++) this.tone(t + i * gap, out, { f, f2: f * rise, vol: 0.05, d: gap * 0.7, glide: gap * 0.6 });
  }

  /* -------------------------------------------------------------------- beds -- */
  private make(b: Bed): Voice {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    const stops: (() => void)[] = [];
    const stop = () => stops.forEach((s) => s());

    const track = TRACKS[b];
    if (track) {
      const el = new Audio(track);
      el.loop = true; el.crossOrigin = "anonymous";
      ctx.createMediaElementSource(el).connect(out);
      el.play().catch(() => {});
      return { out, level: 0.9, stop: () => el.pause() };
    }

    let next = ctx.currentTime + 0.1, step = 0, note = 0;
    switch (b) {
      case "country": {
        stops.push(this.air(out, { type: "bandpass", f: 500, q: 0.8, vol: 0.18, swell: 0.6, rate: 0.06, sweep: 0.5 }));
        stops.push(this.pad(out, [38, 45, 52, 54], 0.035, 700));
        return { out, level: 0.8, stop };
      }
      case "coast": {
        // Taarab feel: maqam Hijaz on D, a lilting 6/8 with a doumbek, over the reef.
        stops.push(this.air(out, { type: "lowpass", f: 520, q: 0.4, vol: 0.2, swell: 0.85, rate: 0.11, sweep: 0.4 }));
        stops.push(this.pad(out, [38, 45], 0.02, 500));
        const scale = [62, 63, 66, 67, 69, 70, 72, 74];
        const beat = 60 / 108 / 2;
        return {
          out, level: 0.75, stop,
          tick: (_from, to) => {
            while (next < to) {
              const s = step % 12;
              if (s === 0 || s === 7) this.tone(next, out, { f: 110, f2: 62, vol: 0.32, d: 0.32, glide: 0.08 });
              if (s === 3 || s === 5 || s === 9 || s === 11) this.hit(next, out, { type: "bandpass", f: 3200, vol: 0.08, d: 0.06 });
              if (Math.random() < (s % 3 === 0 ? 0.85 : 0.35)) {
                note = Math.max(0, Math.min(scale.length - 1, note + pick([-2, -1, -1, 1, 1, 2, 0])));
                this.pluck(next, out, scale[note], 0.12);
              }
              step++; next += beat * (s % 2 ? 0.92 : 1.08);
            }
          },
        };
      }
      case "tsavo": {
        stops.push(this.air(out, { type: "bandpass", f: 750, q: 0.6, vol: 0.16, swell: 0.7, rate: 0.08, sweep: 0.6 }));
        stops.push(this.pad(out, [36, 43], 0.03, 400));
        return {
          out, level: 0.8, stop,
          tick: (_f, to) => {
            while (next < to) {
              if (Math.random() < 0.5) this.chirp(next, out, rnd(700, 950), 5 + Math.floor(rnd(0, 4)), 0.16, 1.2);
              else this.hit(next, out, { type: "highpass", f: 5000, vol: 0.03, d: 0.4 });
              next += rnd(3, 7);
            }
          },
        };
      }
      case "nairobi": {
        // City beat, 100 bpm, A minor pentatonic bass.
        stops.push(this.pad(out, [57, 60, 64, 67], 0.022, 1400));
        const sixteenth = 60 / 100 / 4;
        const bass = [45, 45, 48, 50, 45, 52, 50, 48];
        return {
          out, level: 0.6, stop,
          tick: (_f, to) => {
            while (next < to) {
              const s = step % 16;
              if (s === 0 || s === 6 || s === 10) this.tone(next, out, { f: 140, f2: 42, vol: 0.5, d: 0.35, glide: 0.11 });
              if (s === 4 || s === 12) { this.hit(next, out, { type: "highpass", f: 1500, vol: 0.18, d: 0.14 }); this.tone(next, out, { f: 190, vol: 0.06, d: 0.08 }); }
              if (s % 2 === 0) this.hit(next + (s % 4 === 2 ? sixteenth * 0.18 : 0), out, { type: "highpass", f: 8000, vol: s % 4 ? 0.035 : 0.05, d: 0.04 });
              if (s % 4 === 0 || s === 7) this.tone(next, out, { f: hz(bass[(step >> 2) % bass.length]), type: "sawtooth", vol: 0.07, d: 0.22 });
              step++; next += sixteenth;
            }
          },
        };
      }
      case "mtkenya": {
        stops.push(this.air(out, { type: "bandpass", f: 1100, q: 1.2, vol: 0.14, swell: 0.8, rate: 0.05, sweep: 0.5 }));
        stops.push(this.pad(out, [40, 47, 54, 57], 0.03, 1100));
        return {
          out, level: 0.8, stop,
          tick: (_f, to) => {
            while (next < to) {
              this.tone(next, out, { f: hz(pick([76, 79, 83, 86])), vol: 0.04, a: 0.01, d: 3.5 });
              next += rnd(2.5, 5);
            }
          },
        };
      }
      case "naivasha": {
        stops.push(this.air(out, { type: "lowpass", f: 900, q: 0.5, vol: 0.12, swell: 0.7, rate: 0.35, sweep: 0.3 }));
        stops.push(this.pad(out, [43, 50, 55, 59], 0.025, 900));
        return {
          out, level: 0.8, stop,
          tick: (_f, to) => {
            while (next < to) {
              // A fish eagle: a falling run of yelps.
              if (Math.random() < 0.45) for (let i = 0; i < 4; i++) this.tone(next + i * 0.2, out, { f: 1500 - i * 140, f2: 1100 - i * 140, vol: 0.04, d: 0.16 });
              else this.chirp(next, out, rnd(2400, 3200), 3, 0.09, 1.4);
              next += rnd(4, 9);
            }
          },
        };
      }
      case "mara": {
        stops.push(this.air(out, { type: "lowpass", f: 380, q: 0.4, vol: 0.1, swell: 0.6, rate: 0.05, sweep: 0.4 }));
        stops.push(this.pad(out, [41, 48, 52, 57], 0.03, 750));
        return {
          out, level: 0.85, stop,
          tick: (_f, to) => {
            while (next < to) {
              // Crickets: short bursts of a high tone, a few at a time.
              const f = rnd(4300, 4900), n = 3 + Math.floor(rnd(0, 3));
              for (let i = 0; i < n; i++) this.tone(next + i * 0.055, out, { f, vol: 0.016, d: 0.03 });
              next += rnd(0.35, 0.9);
            }
          },
        };
      }
    }
  }
}

let engine: Engine | null = null;
export const audio = () => (engine ??= new Engine());
