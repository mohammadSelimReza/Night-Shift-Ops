import { describe, expect, it } from "vitest";
import { growRect, SCATTER_MARGIN, scatterPoints, seededRandom, type Rect } from "./scatter";

const SQUARE: Rect = { x1: -8, z1: -8, x2: 8, z2: 8 };
const PAVED: Rect[] = [
  SQUARE,
  { x1: -2, z1: 8, x2: 2, z2: 26 },
  { x1: -2, z1: -26, x2: 2, z2: -8 },
  { x1: 8, z1: -2, x2: 26, z2: 2 },
  { x1: -26, z1: -2, x2: -8, z2: 2 },
];

const within = (p: { x: number; z: number }, r: Rect, margin: number) =>
  p.x > Math.min(r.x1, r.x2) - margin && p.x < Math.max(r.x1, r.x2) + margin &&
  p.z > Math.min(r.z1, r.z2) - margin && p.z < Math.max(r.z1, r.z2) + margin;

describe("seededRandom", () => {
  it("repeats the same sequence for a seed and stays in [0, 1)", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const seq = Array.from({ length: 1000 }, () => a());
    expect(seq).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(seq.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(seededRandom(43)()).not.toBe(seq[0]);
  });
});

describe("growRect", () => {
  it("normalizes swapped corners and grows every side", () => {
    expect(growRect({ x1: 4, z1: 2, x2: -4, z2: -2 }, 1)).toEqual({ x1: -5, z1: -3, x2: 5, z2: 3 });
  });
});

describe("scatterPoints", () => {
  it("returns the requested number of points when there is room", () => {
    expect(scatterPoints(500, 40, PAVED, 1)).toHaveLength(500);
  });

  it("is deterministic for a seed and changes with the seed", () => {
    expect(scatterPoints(200, 30, PAVED, 7)).toEqual(scatterPoints(200, 30, PAVED, 7));
    expect(scatterPoints(200, 30, PAVED, 8)).not.toEqual(scatterPoints(200, 30, PAVED, 7));
  });

  it("keeps every point inside the disc", () => {
    for (const p of scatterPoints(2000, 25, [], 3)) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(25);
  });

  it("never puts a point on, or within the margin of, an excluded rect", () => {
    const pts = scatterPoints(3000, 40, PAVED, 5);
    for (const p of pts) for (const r of PAVED) expect(within(p, r, SCATTER_MARGIN - 1e-9)).toBe(false);
  });

  it("accepts rects with their corners in any order", () => {
    const flipped: Rect = { x1: 8, z1: 8, x2: -8, z2: -8 };
    for (const p of scatterPoints(800, 15, [flipped], 9)) expect(within(p, SQUARE, SCATTER_MARGIN - 1e-9)).toBe(false);
  });

  it("gives each point a rotation in [0, 2π) that varies", () => {
    const rs = scatterPoints(300, 20, [], 11).map((p) => p.r);
    expect(rs.every((r) => r >= 0 && r < Math.PI * 2)).toBe(true);
    expect(Math.max(...rs) - Math.min(...rs)).toBeGreaterThan(5);
  });

  it("respects the minimum gap between points", () => {
    const pts = scatterPoints(300, 30, PAVED, 3, 1.5);
    expect(pts).toHaveLength(300);
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++)
        expect(Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z)).toBeGreaterThanOrEqual(1.5);
  });

  it("returns fewer points instead of hanging when the gap cannot fit them all", () => {
    const pts = scatterPoints(10_000, 5, [], 4, 2);
    expect(pts.length).toBeGreaterThan(5);
    expect(pts.length).toBeLessThan(40);
  });

  it("spreads points over the whole disc", () => {
    const pts = scatterPoints(2000, 30, [], 12);
    const quadrants = [0, 0, 0, 0];
    for (const p of pts) quadrants[(p.x < 0 ? 0 : 1) + (p.z < 0 ? 0 : 2)]++;
    for (const n of quadrants) expect(n).toBeGreaterThan(400);
    const outer = pts.filter((p) => Math.hypot(p.x, p.z) > 15).length;
    expect(outer / pts.length).toBeGreaterThan(0.65); // uniform by area: 75 % lies beyond half the radius
  });

  it("returns nothing for a zero count or a fully excluded disc", () => {
    expect(scatterPoints(0, 30, PAVED, 1)).toEqual([]);
    expect(scatterPoints(50, 5, [{ x1: -10, z1: -10, x2: 10, z2: 10 }], 1)).toEqual([]);
  });
});
