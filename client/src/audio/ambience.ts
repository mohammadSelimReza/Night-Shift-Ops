export type Surface = "stone" | "grass";

export interface Point {
  x: number;
  z: number;
}

/** One rounded cricket pulse: silent at `on`, loudest at `peak`, silent again at `off` (seconds). */
export interface Pulse {
  on: number;
  peak: number;
  off: number;
}

export interface CricketCluster {
  start: number;
  end: number;
  /** Earliest time the same cricket may start its next cluster. */
  next: number;
  freq: number;
  pan: number;
  /** Relative loudness 0..1 (near or far cricket). */
  level: number;
  pulses: Pulse[];
}

export interface StepSound {
  /** Band-pass centre of the noise burst, Hz. */
  freq: number;
  q: number;
  attack: number;
  decay: number;
  gain: number;
  thudFreq: number;
  thudDecay: number;
  thudGain: number;
}

const FOUNTAIN_NEAR = 3;
const FOUNTAIN_FAR = 18;
const FOUNTAIN_MAX_PAN = 0.6;
const STEP_JITTER = 0.08;

/** Pure: 1 inside `near`, 0 beyond `far`, smoothstep in between. */
export function distanceGain(d: number, near: number, far: number): number {
  if (Number.isNaN(d)) return 0;
  if (d <= near) return 1;
  if (d >= far) return 0;
  const t = (d - near) / (far - near);
  return 1 - t * t * (3 - 2 * t);
}

/** Fountain loudness (0..1) and stereo pan; the camera never rotates and looks down -z, so screen-right is +x. */
export function fountainMix(listener: Point, fountain: Point): { gain: number; pan: number } {
  const dx = fountain.x - listener.x;
  const dz = fountain.z - listener.z;
  return {
    gain: distanceGain(Math.hypot(dx, dz), FOUNTAIN_NEAR, FOUNTAIN_FAR),
    pan: (FOUNTAIN_MAX_PAN * dx) / Math.hypot(dx, dz, 1),
  };
}

/** Deterministic PRNG, so offline renders (and their measured levels) are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One cricket's burst: 2–5 chirps of 3–4 short pulses, then a rest. */
export function planCricketCluster(rand: () => number, start: number): CricketCluster {
  const chirps = 2 + Math.floor(rand() * 4);
  const pulsesPerChirp = 3 + Math.floor(rand() * 2);
  const pulse = 0.014 + rand() * 0.006;
  const gap = 0.012 + rand() * 0.006;
  const period = 0.26 + rand() * 0.14;
  const pulses: Pulse[] = [];
  let at = start;
  for (let c = 0; c < chirps; c++) {
    for (let p = 0; p < pulsesPerChirp; p++) {
      const on = at + p * (pulse + gap);
      pulses.push({ on, peak: on + pulse * 0.3, off: on + pulse });
    }
    if (c < chirps - 1) at += period * (0.92 + rand() * 0.16);
  }
  const end = pulses[pulses.length - 1].off;
  return {
    start,
    end,
    next: end + 1.5 + rand() * 5,
    freq: 3900 + rand() * 1300,
    pan: (rand() * 2 - 1) * 0.85,
    level: 0.45 + rand() * 0.55,
    pulses,
  };
}

/** Footstep recipe: stone is a bright, crisp tap; grass a darker, softer brush. Slight random pitch. */
export function footstepSound(surface: Surface, rand: () => number): StepSound {
  const pitch = 1 + (rand() * 2 - 1) * STEP_JITTER;
  const gain = 0.85 + rand() * 0.15;
  const base = surface === "stone"
    ? { freq: 2300, q: 0.9, attack: 0.002, decay: 0.05, thudFreq: 105, thudDecay: 0.07, thudGain: 0.5 }
    : { freq: 520, q: 0.6, attack: 0.009, decay: 0.1, thudFreq: 78, thudDecay: 0.1, thudGain: 0.65 };
  return { ...base, freq: base.freq * pitch, thudFreq: base.thudFreq * pitch, gain };
}

/** Footstep timing: one step as soon as walking starts, then one every `interval` seconds while moving. */
export function createStepCadence(interval = 0.4) {
  let elapsed = 0;
  let walking = false;
  return {
    update(dt: number, moving: boolean): boolean {
      if (!moving) {
        walking = false;
        return false;
      }
      if (!walking) {
        walking = true;
        elapsed = 0;
        return true;
      }
      elapsed += dt;
      if (elapsed < interval) return false;
      elapsed %= interval;
      return true;
    },
  };
}
