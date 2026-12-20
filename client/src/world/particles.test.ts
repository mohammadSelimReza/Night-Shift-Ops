import { describe, it, expect } from "vitest";
import {
  densityCount, takeSpawns, newParticle, spawnSmoke, stepSmoke, smokeAlpha, smokeSize, fireflyPosition, fireflyGlow,
  spawnEmber, stepEmber, emberAlpha, emberColor,
  type Particle, type SmokeParams,
} from "./particles";

const still = { x: 0, y: 0, z: 0 };
const smoke = (over: Partial<SmokeParams> = {}): SmokeParams => ({ rise: 1, spread: 0, wind: still, size: 1, ...over });
const steps = (seconds: number, dt: number) => Math.round(seconds / dt);

function puff(seed: number, params: SmokeParams, seconds: number): Particle {
  const p = newParticle();
  spawnSmoke(p, seed, params);
  for (let i = 0; i < steps(seconds, 1 / 60); i++) stepSmoke(p, 1 / 60, params);
  return p;
}

describe("smoke puff motion", () => {
  it("rises about `rise` metres per second", () => {
    expect(puff(0.42, smoke(), 2).y).toBeGreaterThan(1.5);
    expect(puff(0.42, smoke(), 2).y).toBeLessThan(2.6);
    expect(puff(0.42, smoke({ rise: 2 }), 2).y).toBeGreaterThan(3);
  });
  it("goes straight up with no spread and no wind", () => {
    const start = newParticle();
    spawnSmoke(start, 0.7, smoke());
    const end = puff(0.7, smoke(), 3);
    expect(end.x).toBeCloseTo(start.x, 9);
    expect(end.z).toBeCloseTo(start.z, 9);
  });
  it("drifts downwind", () => {
    const p = puff(0.3, smoke({ wind: { x: 1, y: 0, z: 0 } }), 3);
    expect(p.x).toBeGreaterThan(1);
    expect(Math.abs(p.z)).toBeLessThan(0.3);
  });
  it("spreads a plume of puffs sideways", () => {
    const plume = [0.05, 0.18, 0.31, 0.44, 0.57, 0.7, 0.83, 0.96].map((s) => puff(s, smoke({ spread: 0.5 }), 3));
    const extent = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(Math.max(extent(plume.map((p) => p.x)), extent(plume.map((p) => p.z)))).toBeGreaterThan(0.6);
  });
  it("lives 4–6 s, then reports itself dead", () => {
    for (const seed of [0.01, 0.5, 0.99]) {
      const p = newParticle();
      spawnSmoke(p, seed, smoke());
      let lived = 0;
      while (stepSmoke(p, 1 / 60, smoke()) && lived < 60) lived += 1 / 60;
      expect(lived).toBeGreaterThan(3.9);
      expect(lived).toBeLessThan(6.1);
    }
  });
  it("is dead until it has been spawned", () => {
    expect(stepSmoke(newParticle(), 1 / 60, smoke())).toBe(false);
  });
});

describe("smoke puff look", () => {
  it("is invisible when it appears and when it dies", () => {
    expect(smokeAlpha(0)).toBe(0);
    expect(smokeAlpha(1)).toBe(0);
    expect(smokeAlpha(1.5)).toBe(0);
  });
  it("is fully visible shortly after leaving the chimney", () => {
    expect(smokeAlpha(0.2)).toBeCloseTo(1, 2);
  });
  it("fades in and out gradually, never popping", () => {
    let prev = smokeAlpha(0);
    for (let u = 0.01; u <= 1; u += 0.01) {
      const a = smokeAlpha(u);
      expect(Math.abs(a - prev)).toBeLessThan(0.15);
      if (u > 0.4) expect(a).toBeLessThanOrEqual(prev + 1e-12);
      prev = a;
    }
  });
  it("expands as it rises", () => {
    let prev = smokeSize(0);
    for (let u = 0.05; u <= 1; u += 0.05) {
      expect(smokeSize(u)).toBeGreaterThan(prev);
      prev = smokeSize(u);
    }
    expect(smokeSize(1)).toBeGreaterThanOrEqual(3 * smokeSize(0));
  });
});

describe("density scaling (quality presets)", () => {
  it("keeps every particle at full density", () => {
    expect(densityCount(40, 1)).toBe(40);
  });
  it("keeps 30% at the low preset and 60% at medium", () => {
    expect(densityCount(40, 0.3)).toBe(12);
    expect(densityCount(40, 0.6)).toBe(24);
  });
  it("clamps scales outside 0.3–1", () => {
    expect(densityCount(40, 0)).toBe(12);
    expect(densityCount(40, 5)).toBe(40);
  });
  it("never thins an effect down to nothing", () => {
    expect(densityCount(2, 0.3)).toBe(1);
  });
});

describe("emission", () => {
  const emitFor = (seconds: number, rate: number, dt = 1 / 60) => {
    const emitter = { carry: 0 };
    let total = 0;
    for (let i = 0; i < Math.round(seconds / dt); i++) total += takeSpawns(emitter, dt, rate);
    return total;
  };
  it("emits rate × time particles regardless of frame rate", () => {
    expect(Math.abs(emitFor(10, 6) - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(emitFor(10, 6, 1 / 144) - 60)).toBeLessThanOrEqual(1);
  });
  it("emits several particles in one long frame", () => {
    expect(takeSpawns({ carry: 0 }, 0.5, 8)).toBe(4);
  });
  it("emits nothing at rate zero", () => {
    expect(emitFor(5, 0)).toBe(0);
  });
});

describe("firefly flight", () => {
  const seeds = Array.from({ length: 40 }, (_, i) => (i + 0.5) / 40);
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };

  it("stays inside its area and hovers above the grass", () => {
    for (const radius of [1, 4]) {
      for (const seed of seeds) {
        for (let t = 0; t < 120; t += 0.25) {
          fireflyPosition(t, seed, radius, a);
          expect(Math.hypot(a.x, a.z)).toBeLessThanOrEqual(radius);
          expect(a.y).toBeGreaterThanOrEqual(0.2);
          expect(a.y).toBeLessThanOrEqual(2.2);
        }
      }
    }
  });
  it("drifts slowly and smoothly, never faster than 1 m/s", () => {
    for (const seed of seeds) {
      for (let t = 0; t < 60; t += 1 / 60) {
        fireflyPosition(t, seed, 6, a);
        fireflyPosition(t + 1 / 60, seed, 6, b);
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 60).toBeLessThanOrEqual(1);
      }
    }
  });
  it("wanders around instead of hovering in one spot", () => {
    for (const seed of [0.1, 0.5, 0.9]) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let t = 0; t < 60; t += 0.5) {
        fireflyPosition(t, seed, 4, a);
        minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x);
        minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z);
      }
      expect(Math.max(maxX - minX, maxZ - minZ)).toBeGreaterThan(0.8);
    }
  });
  it("gives each firefly its own path", () => {
    fireflyPosition(10, 0.1, 4, a);
    fireflyPosition(10, 0.2, 4, b);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.1);
  });
});

describe("firefly glow", () => {
  const seeds = Array.from({ length: 24 }, (_, i) => (i + 0.5) / 24);
  const DT = 1 / 120;
  const trace = (seed: number, seconds = 30) => Array.from({ length: Math.round(seconds / DT) }, (_, i) => fireflyGlow(i * DT, seed));

  it("stays between 0 and 1", () => {
    for (const seed of seeds) for (const v of trace(seed)) expect(v >= 0 && v <= 1).toBe(true);
  });
  it("pulses slowly: at least 2 s between peaks, but it does pulse", () => {
    for (const seed of seeds) {
      const glow = trace(seed);
      const peaks: number[] = [];
      for (let i = 1; i < glow.length - 1; i++) if (glow[i] > glow[i - 1] && glow[i] >= glow[i + 1]) peaks.push(i * DT);
      expect(peaks.length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < peaks.length; i++) expect(peaks[i] - peaks[i - 1]).toBeGreaterThanOrEqual(2);
    }
  });
  it("never flashes: brightness changes by at most π/2 per second", () => {
    for (const seed of seeds) {
      const glow = trace(seed);
      for (let i = 1; i < glow.length; i++) expect(Math.abs(glow[i] - glow[i - 1]) / DT).toBeLessThanOrEqual(Math.PI / 2);
    }
  });
  it("dims well between pulses", () => {
    const glow = trace(0.37);
    expect(Math.min(...glow)).toBeLessThan(0.3);
    expect(Math.max(...glow)).toBeGreaterThan(0.9);
  });
  it("pulses out of step across the swarm", () => {
    const now = seeds.map((s) => fireflyGlow(0, s));
    expect(Math.max(...now) - Math.min(...now)).toBeGreaterThan(0.5);
  });
});

describe("ember motion", () => {
  const seeds = Array.from({ length: 30 }, (_, i) => (i + 0.5) / 30);
  const ember = (seed: number, seconds: number) => {
    const p = newParticle();
    spawnEmber(p, seed);
    for (let i = 0; i < steps(seconds, 1 / 60); i++) stepEmber(p, 1 / 60);
    return p;
  };

  it("starts inside the fire bed", () => {
    for (const seed of seeds) {
      const p = ember(seed, 0);
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(0.3);
      expect(p.y).toBe(0);
    }
  });
  it("rises from the coals", () => {
    for (const seed of seeds) expect(ember(seed, 0.5).y).toBeGreaterThan(0.25);
  });
  it("slows down as it rises", () => {
    for (const seed of seeds) {
      const p = newParticle();
      spawnEmber(p, seed);
      const launch = p.vy;
      expect(ember(seed, 0.8).vy).toBeLessThan(launch * 0.8);
    }
  });
  it("is short-lived: visible for at least half a second, gone within 2 s", () => {
    for (const seed of seeds) {
      const p = newParticle();
      spawnEmber(p, seed);
      let lived = 0;
      while (stepEmber(p, 1 / 60) && lived < 60) lived += 1 / 60;
      expect(lived).toBeGreaterThan(0.6);
      expect(lived).toBeLessThan(2);
    }
  });
  it("stays near the forge instead of shooting off", () => {
    for (const seed of seeds) {
      const start = ember(seed, 0);
      const p = newParticle();
      spawnEmber(p, seed);
      while (stepEmber(p, 1 / 60)) {
        expect(Math.hypot(p.x - start.x, p.z - start.z)).toBeLessThan(0.6);
        expect(p.y).toBeLessThan(2.5);
      }
    }
  });
});

describe("ember look", () => {
  it("is invisible when it appears and when it burns out", () => {
    expect(emberAlpha(0)).toBe(0);
    expect(emberAlpha(1)).toBe(0);
    expect(emberAlpha(1.2)).toBe(0);
    expect(emberAlpha(0.25)).toBeGreaterThan(0.6);
  });
  it("fades without popping", () => {
    for (let u = 0.01; u <= 1; u += 0.01) expect(Math.abs(emberAlpha(u) - emberAlpha(u - 0.01))).toBeLessThan(0.1);
  });
  it("cools from yellow-orange to deep red", () => {
    const c = { r: 0, g: 0, b: 0 };
    const warmth = (u: number) => { emberColor(u, c); return c.g / c.r; };
    expect(warmth(0)).toBeGreaterThan(0.6);
    expect(warmth(1)).toBeLessThan(0.25);
    for (let u = 0.05; u <= 1; u += 0.05) expect(warmth(u)).toBeLessThan(warmth(u - 0.05));
  });
});
