import { describe, it, expect, vi, beforeEach } from "vitest";
import * as THREE from "three";
import { loadCharacter } from "./assets";
import { createVillagers, isInPath, seededRandom, stepAlongRoute, turnToward } from "./villagers";

vi.mock("./assets", async () => {
  const THREE = await import("three");
  return {
    loadCharacter: vi.fn(async (url: string) => {
      if (url.includes("missing")) throw new Error(`404 ${url}`);
      const root = new THREE.Group();
      for (const name of ["Knight_Body", "1H_Sword", "Round_Shield"]) root.add(Object.assign(new THREE.Mesh(), { name }));
      const clips = ["Idle", "Walking_A", "Stand", "Stroll"].map((n) => new THREE.AnimationClip(n, 1, []));
      return { root, clips };
    }),
  };
});

const never = () => 0.99; // dice that never ask for a pause
const dice = (...rolls: number[]) => { let i = 0; return () => rolls[i++ % rolls.length]; };
const at = (x: number, z: number, index: number, wait = 0) => ({ index, pos: { x, z }, wait });
const line = [{ x: 0, z: 0 }, { x: 10, z: 0 }];
const square = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 2 }, { x: 0, z: 2 }];
const EAST = Math.PI / 2; // heading for +x; 0 is +z

describe("stepAlongRoute", () => {
  it("walks toward the current waypoint at the given speed", () => {
    const s = stepAlongRoute(at(0, 0, 1), line, 1.4, 1, never);
    expect(s.pos.x).toBeCloseTo(1.4);
    expect(s.pos.z).toBeCloseTo(0);
    expect(s).toMatchObject({ index: 1, wait: 0, moving: true });
    expect(s.heading).toBeCloseTo(EAST);
  });

  it("is pure: same input gives the same output and the input is untouched", () => {
    const state = at(1, 0, 1);
    const before = structuredClone(state);
    const a = stepAlongRoute(state, square, 1, 0.5, never);
    const b = stepAlongRoute(state, square, 1, 0.5, never);
    expect(state).toEqual(before);
    expect(a).toEqual(b);
    expect(a.pos).not.toBe(state.pos);
  });

  it("carries leftover distance round a corner", () => {
    const s = stepAlongRoute(at(1.5, 0, 1), square, 1, 1, never);
    expect(s.index).toBe(2);
    expect(s.pos.x).toBeCloseTo(2);
    expect(s.pos.z).toBeCloseTo(0.5);
    expect(s.heading).toBeCloseTo(0);
  });

  it("loops from the last waypoint back to the first", () => {
    const s = stepAlongRoute(at(0.5, 2, 3), square, 1, 1, never);
    expect(s.index).toBe(0);
    expect(s.pos.x).toBeCloseTo(0);
    expect(s.pos.z).toBeCloseTo(1.5);
  });

  it("turns round at the end of an out-and-back road", () => {
    const s = stepAlongRoute(at(9, 0, 1), line, 1, 2, never);
    expect(s.index).toBe(0);
    expect(s.pos.x).toBeCloseTo(9);
    expect(s.heading).toBeCloseTo(-EAST);
  });

  it("pauses at a waypoint when the dice say so, idling and facing the next leg", () => {
    // First roll decides to pause, second picks the length: 2 + 4 × 0.5 = 4 s.
    const s = stepAlongRoute(at(1.5, 0, 1), square, 1, 1, dice(0, 0.5));
    expect(s.pos).toEqual({ x: 2, z: 0 });
    expect(s.wait).toBeCloseTo(3.5); // 0.5 s of the pause already spent this step
    expect(s).toMatchObject({ index: 2, moving: false });
    expect(s.heading).toBeCloseTo(0);
  });

  it("finishes a pause, then walks on with the time left over", () => {
    const s = stepAlongRoute(at(2, 0, 2, 0.25), square, 1, 1, never);
    expect(s.wait).toBe(0);
    expect(s.pos.z).toBeCloseTo(0.75);
    expect(s.moving).toBe(true);
  });

  it("pauses at some waypoints only, each for 2–6 s, identically for the same seed", () => {
    const walk = (seed: number) => {
      const rng = seededRandom(seed);
      let s = { ...at(0, 0, 1), heading: 0, moving: true };
      const pauses: number[] = [];
      let arrivals = 0;
      for (let t = 0; t < 300; t += 1 / 30) {
        const next = stepAlongRoute(s, square, 1.4, 1 / 30, rng);
        if (next.index !== s.index) arrivals++;
        if (next.wait > 0 && s.wait === 0) pauses.push(next.wait);
        s = next;
      }
      return { s, pauses, arrivals };
    };
    const a = walk(7);
    expect(a.pauses.length).toBeGreaterThan(0);
    expect(a.pauses.length).toBeLessThan(a.arrivals);
    for (const p of a.pauses) {
      expect(p).toBeGreaterThan(2 - 1 / 30);
      expect(p).toBeLessThanOrEqual(6);
    }
    expect(walk(7)).toEqual(a);
    expect(walk(8).s).not.toEqual(a.s);
  });

  it("copes with empty, single-point and zero-length routes", () => {
    for (const route of [[], [{ x: 1, z: 1 }], [{ x: 1, z: 1 }, { x: 1, z: 1 }]]) {
      const s = stepAlongRoute(at(1, 1, 0), route, 1.4, 1, never);
      expect(Number.isFinite(s.pos.x) && Number.isFinite(s.pos.z) && Number.isFinite(s.heading)).toBe(true);
      expect(s.moving).toBe(false);
    }
  });

  it("can write into an out object — even the state itself — instead of allocating", () => {
    const state = { ...at(1.5, 0, 1), heading: 0, moving: false };
    const expected = stepAlongRoute(state, square, 1, 1, never);
    const result = stepAlongRoute(state, square, 1, 1, never, state);
    expect(result).toBe(state);
    expect(result).toEqual(expected);
  });
});

describe("isInPath", () => {
  it("sees someone standing in the walkway ahead", () => {
    expect(isInPath({ x: 0, z: 0 }, EAST, { x: 1.2, z: 0.3 })).toBe(true);
  });

  it("ignores someone behind, off to the side, or further than 1.6 m", () => {
    expect(isInPath({ x: 0, z: 0 }, EAST, { x: -1, z: 0 })).toBe(false);
    expect(isInPath({ x: 0, z: 0 }, EAST, { x: 0.8, z: 1.2 })).toBe(false);
    expect(isInPath({ x: 0, z: 0 }, EAST, { x: 1.7, z: 0 })).toBe(false);
  });
});

describe("turnToward", () => {
  it("turns part of the way each frame and settles on the target", () => {
    const first = turnToward(0, 1, 8, 1 / 60);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);
    let yaw = 0;
    for (let i = 0; i < 120; i++) yaw = turnToward(yaw, 1, 8, 1 / 60);
    expect(yaw).toBeCloseTo(1, 3);
  });

  it("takes the short way across ±π", () => {
    expect(Math.abs(turnToward(3, -3, 8, 1 / 60))).toBeGreaterThan(3);
    let yaw = 3;
    for (let i = 0; i < 120; i++) yaw = turnToward(yaw, -3, 8, 1 / 60);
    expect(yaw).toBeCloseTo(-3, 3);
  });
});

describe("seededRandom", () => {
  it("repeats for a seed, differs between seeds, and stays in [0, 1)", () => {
    const roll = (seed: number) => { const r = seededRandom(seed); return Array.from({ length: 50 }, r); };
    expect(roll(1)).toEqual(roll(1));
    expect(roll(1)).not.toEqual(roll(2));
    expect(roll(3).every((n) => n >= 0 && n < 1)).toBe(true);
  });
});

describe("createVillagers", () => {
  const v3 = (x: number, z: number) => new THREE.Vector3(x, 0, z);
  const road = (z: number) => [v3(0, z), v3(20, z)];
  const run = (v: { update(dt: number): void }, seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 30); i++) v.update(1 / 30);
  };

  beforeEach(() => { vi.mocked(loadCharacter).mockClear(); });

  it("puts one villager per route in the scene, cycling the models, weapons hidden", async () => {
    const scene = new THREE.Scene();
    const v = await createVillagers(scene, { routes: [road(0), road(2), road(4)], models: ["/a.glb", "/b.glb"] });
    expect(v.positions()).toHaveLength(3);
    expect(scene.children).toHaveLength(3);
    expect(vi.mocked(loadCharacter).mock.calls.map(([url]) => url)).toEqual(["/a.glb", "/b.glb", "/a.glb"]);
    scene.traverse((o) => {
      if (/Sword|Shield/.test(o.name)) expect(o.visible).toBe(false);
      if (o.name === "Knight_Body") expect(o.visible).toBe(true);
    });
  });

  it("walks them along their routes and keeps positions() one live list", async () => {
    const v = await createVillagers(new THREE.Scene(), { routes: [road(0)], models: ["/a.glb"] });
    const list = v.positions();
    expect(list[0].x).toBeCloseTo(0);
    run(v, 4);
    expect(v.positions()).toBe(list);
    expect(list[0].x).toBeGreaterThan(2);
    expect(list[0].z).toBeCloseTo(0);
  });

  it("stops for a player in its path, faces them, and walks on once they step aside", async () => {
    const scene = new THREE.Scene();
    const player = v3(4, 0.4);
    const v = await createVillagers(scene, { routes: [road(0)], models: ["/a.glb"], player: () => player });
    run(v, 8);
    const stopped = v.positions()[0].x;
    expect(stopped).toBeGreaterThan(2.3);
    expect(stopped).toBeLessThan(2.6);
    run(v, 3);
    expect(v.positions()[0].x).toBeCloseTo(stopped, 5);
    expect(scene.children[0].rotation.y).toBeCloseTo(Math.atan2(player.x - stopped, player.z), 2);
    player.set(4, 0, 5);
    run(v, 3);
    expect(v.positions()[0].x).toBeGreaterThan(stopped + 2);
  });

  it("plays the configured clip names", async () => {
    const asked = vi.spyOn(THREE.AnimationMixer.prototype, "clipAction");
    const v = await createVillagers(new THREE.Scene(), { routes: [road(0)], models: ["/a.glb"], clips: { idle: "Stand", walk: "Stroll" } });
    run(v, 3);
    const names = new Set(asked.mock.calls.map(([clip]) => (typeof clip === "string" ? clip : clip.name)));
    expect(names).toEqual(new Set(["Stand", "Stroll"]));
    asked.mockRestore();
  });

  it("skips a model that fails to load and keeps the rest", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const v = await createVillagers(new THREE.Scene(), { routes: [road(0), road(2)], models: ["/a.glb", "/missing.glb"] });
    expect(v.positions()).toHaveLength(1);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("dispose takes every villager out of the scene", async () => {
    const scene = new THREE.Scene();
    const v = await createVillagers(scene, { routes: [road(0), road(2)], models: ["/a.glb"] });
    v.dispose();
    expect(scene.children).toHaveLength(0);
    expect(v.positions()).toHaveLength(0);
  });
});
