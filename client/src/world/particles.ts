const TAU = Math.PI * 2;
const MIN_DENSITY = 0.3;

/** Deterministic pseudo-random value in [0, 1) for any input. */
function hash(n: number): number {
  const x = Math.sin(n) * 43758.5453123;
  return x - Math.floor(x);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export const clampDensity = (scale: number): number => Math.min(1, Math.max(MIN_DENSITY, scale));

/** How many of `max` particles a quality preset keeps (scale 0.3–1, never zero). */
export function densityCount(max: number, scale: number): number {
  return Math.max(1, Math.round(max * clampDensity(scale)));
}

/** Particles due this frame at `rate` per second; the fractional remainder carries over so emission is frame-rate independent. */
export function takeSpawns(emitter: { carry: number }, dt: number, rate: number): number {
  emitter.carry += dt * rate;
  const n = Math.floor(emitter.carry + 1e-9);
  emitter.carry -= n;
  return n;
}

/** One simulated particle, in the effect's local space (metres, seconds). Dead while age >= life. */
export interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; seed: number; size: number }

export function newParticle(): Particle {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, seed: 0, size: 0 };
}

// ── Smoke ────────────────────────────────────────────────────────────────

export interface SmokeParams { rise: number; spread: number; wind: { x: number; y: number; z: number }; size: number }

const SMOKE_MOUTH = 0.12;
const SMOKE_LIFE_MIN = 4.2;
const SMOKE_LIFE_SPAN = 1.8;
export const SMOKE_LIFE_MAX = SMOKE_LIFE_MIN + SMOKE_LIFE_SPAN;

export function spawnSmoke(p: Particle, seed: number, params: SmokeParams): void {
  const angle = hash(seed * 91.7 + 0.13) * TAU;
  const push = params.spread * (0.35 + 0.65 * hash(seed * 37.3 + 0.71));
  const mouth = SMOKE_MOUTH * hash(seed * 53.1 + 0.29);
  p.x = Math.cos(angle) * mouth;
  p.y = 0;
  p.z = Math.sin(angle) * mouth;
  p.vx = Math.cos(angle) * push;
  p.vy = params.rise * 1.25;
  p.vz = Math.sin(angle) * push;
  p.age = 0;
  p.life = SMOKE_LIFE_MIN + SMOKE_LIFE_SPAN * hash(seed * 17.9 + 0.47);
  p.seed = seed;
  p.size = params.size * (0.8 + 0.4 * hash(seed * 71.3 + 0.91));
}

/** Advances one puff; returns false once it has died. Hot puffs leave fast, slow as they cool, and the wind takes over. */
export function stepSmoke(p: Particle, dt: number, params: SmokeParams): boolean {
  p.age += dt;
  if (p.age >= p.life) return false;
  const u = p.age / p.life;
  const lift = 1 - Math.exp(-0.9 * dt);
  const drift = 1 - Math.exp(-0.5 * dt);
  p.vy += (params.rise * (1 - 0.45 * u) + params.wind.y - p.vy) * lift;
  p.vx += (params.wind.x - p.vx) * drift;
  p.vz += (params.wind.z - p.vz) * drift;
  const sway = params.spread * 0.6 * dt;
  p.vx += Math.sin(p.age * 1.7 + p.seed * 40) * sway;
  p.vz += Math.cos(p.age * 1.3 + p.seed * 23) * sway;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  return true;
}

/** Opacity over a puff's life (u = age / life): quick fade-in, long soft fade-out. */
export function smokeAlpha(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  return smoothstep(0, 0.12, u) * (1 - smoothstep(0.35, 1, u));
}

/** Size multiplier over a puff's life: expands fast as it leaves the chimney, then keeps billowing. */
export function smokeSize(u: number): number {
  const k = 1 - Math.min(1, Math.max(0, u));
  return 0.6 + 1.9 * (1 - k * k);
}

// ── Fireflies ────────────────────────────────────────────────────────────

/** Smooth 1-D gradient noise in [-1, 1]; it moves at most 2 units per unit of x, so paths never jump. */
function noise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const fade = f * f * f * (f * (f * 6 - 15) + 10);
  const a = (hash(i * 127.1 + 311.7) * 2 - 1) * f;
  const b = (hash((i + 1) * 127.1 + 311.7) * 2 - 1) * (f - 1);
  return 2 * (a + (b - a) * fade);
}

/** Where a firefly is at time t: a home spot inside the area plus a slow noise wander, 0.25–1.95 m above the ground. */
export function fireflyPosition<T extends { x: number; y: number; z: number }>(t: number, seed: number, radius: number, out: T): T {
  const wander = Math.min(1.6, radius * 0.3);
  const home = Math.max(0, radius - wander * Math.SQRT2) * Math.sqrt(hash(seed * 12.99 + 1.3));
  const angle = hash(seed * 78.23 + 4.1) * TAU;
  const s = t * (0.1 + 0.08 * hash(seed * 39.4 + 2.2)) + seed * 113;
  out.x = Math.cos(angle) * home + noise1(s) * wander;
  out.z = Math.sin(angle) * home + noise1(s + 51.7) * wander;
  out.y = 0.6 + hash(seed * 7.7 + 0.5) + noise1(s * 0.8 + 23.3) * 0.35;
  return out;
}

/** Brightness 0.12–1: a smooth glow-and-rest cycle with its own 2.6–5.2 s period, so the swarm never blinks in unison or strobes. */
export function fireflyGlow(t: number, seed: number): number {
  const period = 2.6 + 2.6 * hash(seed * 19.19 + 3.3);
  const wave = 0.5 - 0.5 * Math.cos(TAU * (t / period + hash(seed * 47.47 + 9.1)));
  return 0.12 + 0.88 * wave * wave;
}

// ── Embers ───────────────────────────────────────────────────────────────

const EMBER_BED = 0.22;
const EMBER_LIFE_MIN = 0.9;
const EMBER_LIFE_SPAN = 0.8;
export const EMBER_LIFE_MAX = EMBER_LIFE_MIN + EMBER_LIFE_SPAN;
// Linear RGB: fresh spark → glowing orange → dying red.
const EMBER_HOT = [1, 0.72, 0.32];
const EMBER_MID = [1, 0.38, 0.08];
const EMBER_COOL = [0.6, 0.1, 0.03];

export function spawnEmber(p: Particle, seed: number): void {
  const angle = hash(seed * 9.13 + 0.3) * TAU;
  const r = EMBER_BED * Math.sqrt(hash(seed * 4.71 + 1.9));
  const kick = hash(seed * 6.37 + 2.7);
  p.x = Math.cos(angle) * r;
  p.y = 0;
  p.z = Math.sin(angle) * r;
  p.vx = Math.cos(angle) * 0.15 * kick;
  p.vy = 0.9 + 0.7 * kick;
  p.vz = Math.sin(angle) * 0.15 * kick;
  p.age = 0;
  p.life = EMBER_LIFE_MIN + EMBER_LIFE_SPAN * hash(seed * 2.93 + 5.1);
  p.seed = seed;
  p.size = 0.07 + 0.04 * hash(seed * 8.17 + 3.3);
}

/** Advances one spark; returns false once it has burnt out. Drag slows the launch to a lazy updraft while it flutters. */
export function stepEmber(p: Particle, dt: number): boolean {
  p.age += dt;
  if (p.age >= p.life) return false;
  p.vy += (0.25 - p.vy) * (1 - Math.exp(-1.4 * dt));
  p.vx += Math.sin(p.age * 3.1 + p.seed * 31) * 0.6 * dt;
  p.vz += Math.cos(p.age * 2.7 + p.seed * 17) * 0.6 * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  return true;
}

export function emberAlpha(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  return smoothstep(0, 0.18, u) * Math.pow(1 - u, 1.3);
}

export function emberColor<T extends { r: number; g: number; b: number }>(u: number, out: T): T {
  const k = Math.min(1, Math.max(0, u)) * 2;
  const from = k < 1 ? EMBER_HOT : EMBER_MID;
  const to = k < 1 ? EMBER_MID : EMBER_COOL;
  const f = k < 1 ? k : k - 1;
  out.r = from[0] + (to[0] - from[0]) * f;
  out.g = from[1] + (to[1] - from[1]) * f;
  out.b = from[2] + (to[2] - from[2]) * f;
  return out;
}
