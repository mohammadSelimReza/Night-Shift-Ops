import * as THREE from "three";
import { loadCharacter } from "./assets";

type XZ = { x: number; z: number };

export interface RouteState { index: number; pos: XZ; wait: number }
export interface RouteStep extends RouteState { heading: number; moving: boolean }

export interface VillagerClips {
  idle?: string;
  walk?: string;
}

export interface VillagerOptions {
  routes: THREE.Vector3[][];
  models: string[];
  player?: () => THREE.Vector3;
  speed?: number;
  clips?: VillagerClips;
  seed?: number;
}

export interface Villagers {
  update(dt: number): void;
  /** Live positions, one per villager; read-only. */
  positions(): THREE.Vector3[];
  dispose(): void;
}

const WALK_SPEED = 1.4;
const PAUSE_CHANCE = 0.35;
const PAUSE_MIN = 2;
const PAUSE_MAX = 6;
const POLITE_RANGE = 1.6;
const PATH_HALF_WIDTH = 0.8;
const YIELD_MIN = 1.2;
const LEAVE_MARGIN = 0.4;
const TURN_RATE = 8;
const FADE = 0.25;
const TAU = Math.PI * 2;
const PROPS = /Sword|Shield|Staff|Wand|Spellbook|Crossbow|Axe|Dagger|Mug|Quiver|Arrow|Knife|Throwable/i;

const blankStep = (): RouteStep => ({ index: 0, pos: { x: 0, z: 0 }, wait: 0, heading: 0, moving: false });

/**
 * Advances a walker `dt` seconds along a looped route. `index` is the waypoint being walked to; on
 * arrival the dice may call a 2–6 s pause. Pure, unless `out` is given — the frame loop passes the
 * state itself so it never allocates.
 */
export function stepAlongRoute(
  state: RouteState, route: XZ[], speed: number, dt: number, rng: () => number, out: RouteStep = blankStep(),
): RouteStep {
  const n = route.length;
  let index = n ? ((state.index % n) + n) % n : 0;
  let x = state.pos.x;
  let z = state.pos.z;
  let wait = Math.max(0, state.wait);
  let time = Math.max(0, dt);
  // At most one lap per call, so zero-length routes cannot spin forever.
  for (let arrivals = 0; n > 0 && time > 0 && arrivals <= n;) {
    if (wait > 0) {
      const spent = Math.min(wait, time);
      wait -= spent;
      time -= spent;
      continue;
    }
    if (speed <= 0) break;
    const target = route[index];
    const dx = target.x - x, dz = target.z - z;
    const d = Math.sqrt(dx * dx + dz * dz), reach = speed * time;
    if (d > reach) {
      x += (dx / d) * reach;
      z += (dz / d) * reach;
      break;
    }
    x = target.x;
    z = target.z;
    time -= d / speed;
    index = (index + 1) % n;
    arrivals++;
    if (rng() < PAUSE_CHANCE) wait = PAUSE_MIN + rng() * (PAUSE_MAX - PAUSE_MIN);
  }

  let heading = 0, moving = false;
  if (n > 0) {
    const target = route[index];
    let hx = target.x - x, hz = target.z - z;
    const away = hx * hx + hz * hz > 1e-8;
    if (!away) {
      const after = route[(index + 1) % n];
      hx = after.x - target.x;
      hz = after.z - target.z;
    }
    heading = hx === 0 && hz === 0 ? 0 : Math.atan2(hx, hz);
    moving = wait <= 0 && away;
  }
  out.index = index;
  out.pos.x = x;
  out.pos.z = z;
  out.wait = wait;
  out.heading = heading;
  out.moving = moving;
  return out;
}

/** Whether `point` stands in the walkway up to `range` metres ahead of someone at `from` facing `heading`. */
export function isInPath(from: XZ, heading: number, point: XZ, range = POLITE_RANGE, halfWidth = PATH_HALF_WIDTH): boolean {
  const dx = point.x - from.x, dz = point.z - from.z;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const along = dx * sin + dz * cos;
  const side = dx * cos - dz * sin;
  return along > 0 && dx * dx + dz * dz < range * range && Math.abs(side) < halfWidth;
}

const wrapAngle = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU);

/** Frame-rate independent ease of a yaw toward `target`, the short way round. */
export function turnToward(current: number, target: number, rate: number, dt: number): number {
  return wrapAngle(current + wrapAngle(target - current) * (1 - Math.exp(-rate * dt)));
}

/** mulberry32: a tiny seeded PRNG so the town's rhythm is the same on every load. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Villager {
  body: THREE.Group;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction | null;
  walk: THREE.AnimationAction | null;
  current: THREE.AnimationAction | null;
  route: THREE.Vector3[];
  state: RouteStep;
  speed: number;
  rng: () => number;
  yielding: boolean;
  yieldTime: number;
}

function play(v: Villager, next: THREE.AnimationAction | null) {
  if (!next || next === v.current) return;
  next.reset().play();
  if (v.current) {
    next.fadeIn(FADE);
    v.current.fadeOut(FADE);
  }
  v.current = next;
}

async function spawnVillager(url: string, route: THREE.Vector3[], speed: number, rng: () => number, clips: Required<VillagerClips>): Promise<Villager> {
  const model = await loadCharacter(url);
  model.root.traverse((o) => { if (PROPS.test(o.name)) o.visible = false; });
  const body = new THREE.Group();
  body.add(model.root);
  const mixer = new THREE.AnimationMixer(model.root);
  const action = (name: string) => {
    const clip = model.clips.find((c) => c.name === name);
    return clip ? mixer.clipAction(clip) : null;
  };
  const start = { index: 1 % route.length, pos: { x: route[0].x, z: route[0].z }, wait: rng() * 2 };
  const state = stepAlongRoute(start, route, 0, 0, rng);
  body.position.set(state.pos.x, 0, state.pos.z);
  body.rotation.y = state.heading;
  const v: Villager = {
    body, root: model.root, mixer, idle: action(clips.idle), walk: action(clips.walk), current: null,
    route, state, speed: speed * (0.92 + 0.16 * rng()), rng, yielding: false, yieldTime: 0,
  };
  play(v, state.moving ? v.walk : v.idle);
  if (v.current) v.current.time = rng() * v.current.getClip().duration; // so identical models don't step in unison
  return v;
}

function yieldsTo(v: Villager, player: XZ, dt: number): boolean {
  const s = v.state;
  if (!v.yielding) {
    v.yielding = s.moving && isInPath(s.pos, s.heading, player);
    v.yieldTime = 0;
  } else {
    v.yieldTime += dt;
    v.yielding = v.yieldTime < YIELD_MIN
      || isInPath(s.pos, s.heading, player, POLITE_RANGE + LEAVE_MARGIN, PATH_HALF_WIDTH + LEAVE_MARGIN);
  }
  return v.yielding;
}

function advance(v: Villager, dt: number, player: THREE.Vector3 | undefined) {
  const s = v.state;
  let face: number;
  if (player && yieldsTo(v, player, dt)) {
    face = Math.atan2(player.x - s.pos.x, player.z - s.pos.z);
    play(v, v.idle);
  } else {
    // Ease off while still turning, so a U-turn doesn't moonwalk.
    const align = Math.max(0, Math.cos(v.body.rotation.y - s.heading));
    stepAlongRoute(s, v.route, v.speed * (0.25 + 0.75 * align), dt, v.rng, s);
    v.body.position.set(s.pos.x, 0, s.pos.z);
    face = s.heading;
    play(v, s.moving ? v.walk : v.idle);
  }
  v.body.rotation.y = turnToward(v.body.rotation.y, face, TURN_RATE, dt);
  v.mixer.update(dt);
}

/** Ambient townsfolk: one per route, looping its waypoints, pausing now and then, yielding to the player. */
export async function createVillagers(scene: THREE.Scene, opts: VillagerOptions): Promise<Villagers> {
  const { routes, models, player, speed = WALK_SPEED, seed = 1 } = opts;
  const clips = { idle: opts.clips?.idle ?? "Idle", walk: opts.clips?.walk ?? "Walking_A" };
  const spawned = await Promise.all(routes.map(async (route, i) => {
    if (!models.length || !route.length) return null;
    const url = models[i % models.length];
    try {
      return await spawnVillager(url, route, speed, seededRandom(seed + i * 0x9e3779b9), clips);
    } catch (err) {
      console.warn(`Villager ${i} skipped: could not load ${url}`, err);
      return null;
    }
  }));
  const villagers = spawned.filter((v): v is Villager => v !== null);
  const positions = villagers.map((v) => v.body.position);
  for (const v of villagers) scene.add(v.body);

  return {
    update(dt: number) {
      const p = player?.();
      for (let i = 0; i < villagers.length; i++) advance(villagers[i], dt, p);
    },
    positions: () => positions,
    dispose() {
      for (const v of villagers) {
        v.mixer.stopAllAction();
        v.mixer.uncacheRoot(v.root);
        scene.remove(v.body);
      }
      villagers.length = 0;
      positions.length = 0;
    },
  };
}
