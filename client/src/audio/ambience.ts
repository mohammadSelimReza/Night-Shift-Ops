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

export interface Ambience {
  start(): Promise<void>;
  setVolume(v: number): void;
  setListener(x: number, z: number): void;
  setFountain(x: number, z: number): void;
  step(surface?: Surface): void;
  mute(m: boolean): void;
  dispose(): void;
}

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  fountainGain: GainNode;
  fountainPan: StereoPannerNode;
  nextCluster: number;
}

const GLIDE = 0.15;
const FADE_IN = 0.6;
const MIN_STEP_GAP = 0.1;
const SCHEDULE_MS = 250;
const LEVEL = { wind: 0.1, fountain: 0.22, cricket: 0.05, step: 0.35 };

const finite = (...v: number[]) => v.every(Number.isFinite);

function noiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(42);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  return buffer;
}

function loopNoise(g: Pick<Graph, "ctx" | "noise">, filter: BiquadFilterType, freq: number, q: number): { out: AudioNode; filter: BiquadFilterNode } {
  const src = g.ctx.createBufferSource();
  src.buffer = g.noise;
  src.loop = true;
  const f = g.ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f);
  src.start();
  return { out: f, filter: f };
}

/** Night ambience: wind, a distance-mixed fountain, cricket clusters and footsteps — all synthesized. */
export function createAmbience(): Ambience {
  let volume = 0.7;
  let muted = false;
  let disposed = false;
  let graph: Graph | null = null;
  let starting: Promise<void> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastStep = -Infinity;
  const listener: Point = { x: 0, z: 0 };
  const fountain: Point = { x: 0, z: 0 };
  const rand = mulberry32(7);

  const glide = (param: AudioParam, value: number) => {
    if (!graph) return;
    param.cancelScheduledValues(graph.ctx.currentTime);
    param.setTargetAtTime(value, graph.ctx.currentTime, GLIDE);
  };
  const applyVolume = () => graph && glide(graph.master.gain, muted ? 0 : volume);
  const applyFountain = () => {
    if (!graph) return;
    const mix = fountainMix(listener, fountain);
    glide(graph.fountainGain.gain, mix.gain * LEVEL.fountain);
    glide(graph.fountainPan.pan, mix.pan);
  };

  const scheduleCrickets = () => {
    if (!graph || disposed) return;
    const { ctx, master } = graph;
    while (graph.nextCluster < ctx.currentTime + 1) {
      const cluster = planCricketCluster(rand, Math.max(graph.nextCluster, ctx.currentTime + 0.05));
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = cluster.freq;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, cluster.start);
      for (const p of cluster.pulses) {
        env.gain.setValueAtTime(0, p.on);
        env.gain.linearRampToValueAtTime(cluster.level * LEVEL.cricket, p.peak);
        env.gain.linearRampToValueAtTime(0, p.off);
      }
      const pan = ctx.createStereoPanner();
      pan.pan.value = cluster.pan;
      osc.connect(env).connect(pan).connect(master);
      osc.start(cluster.start);
      osc.stop(cluster.end + 0.05);
      graph.nextCluster = cluster.next;
    }
  };

  const build = (ctx: AudioContext): Graph => {
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const base = { ctx, noise: noiseBuffer(ctx) };
    const wind = loopNoise(base, "lowpass", 420, 0.5);
    const windGain = ctx.createGain();
    windGain.gain.value = LEVEL.wind;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = LEVEL.wind * 0.5;
    lfo.connect(lfoDepth).connect(windGain.gain);
    lfo.start();
    wind.out.connect(windGain).connect(master);
    const water = loopNoise(base, "bandpass", 1100, 0.7);
    const fountainGain = ctx.createGain();
    fountainGain.gain.value = 0;
    const fountainPan = ctx.createStereoPanner();
    water.out.connect(fountainGain).connect(fountainPan).connect(master);
    return { ...base, master, fountainGain, fountainPan, nextCluster: ctx.currentTime + 0.5 };
  };

  const playStep = (surface: Surface) => {
    if (!graph) return;
    const { ctx, master, noise } = graph;
    const s = footstepSound(surface, rand);
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = s.freq;
    band.Q.value = s.q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(s.gain * LEVEL.step, t + s.attack);
    env.gain.setTargetAtTime(0, t + s.attack, s.decay / 3);
    src.connect(band).connect(env).connect(master);
    src.start(t);
    src.stop(t + s.attack + s.decay * 4);
    const thud = ctx.createOscillator();
    thud.frequency.value = s.thudFreq;
    const thudEnv = ctx.createGain();
    thudEnv.gain.setValueAtTime(0, t);
    thudEnv.gain.linearRampToValueAtTime(s.thudGain * LEVEL.step, t + 0.004);
    thudEnv.gain.setTargetAtTime(0, t + 0.004, s.thudDecay / 3);
    thud.connect(thudEnv).connect(master);
    thud.start(t);
    thud.stop(t + s.thudDecay * 4);
  };

  return {
    start() {
      if (disposed) return Promise.resolve();
      starting ??= (async () => {
        const ctx = new AudioContext();
        graph = build(ctx);
        await ctx.resume();
        if (disposed) return;
        graph.master.gain.setValueAtTime(0, ctx.currentTime);
        graph.master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, FADE_IN);
        applyFountain();
        scheduleCrickets();
        timer = setInterval(scheduleCrickets, SCHEDULE_MS);
      })();
      return starting;
    },
    setVolume(v) {
      if (!Number.isFinite(v)) return;
      volume = Math.min(1, Math.max(0, v));
      applyVolume();
    },
    setListener(x, z) {
      if (!finite(x, z)) return;
      Object.assign(listener, { x, z });
      applyFountain();
    },
    setFountain(x, z) {
      if (!finite(x, z)) return;
      Object.assign(fountain, { x, z });
      applyFountain();
    },
    step(surface = "stone") {
      if (!graph || disposed || muted) return;
      const t = graph.ctx.currentTime;
      if (t - lastStep < MIN_STEP_GAP) return;
      lastStep = t;
      playStep(surface);
    },
    mute(m) {
      muted = m;
      applyVolume();
    },
    dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      timer = null;
      graph?.ctx.close();
    },
  };
}
