import { describe, it, expect } from "vitest";
import { markAt, roadFromRect, worldToMap, type MapMark, type MinimapPlace } from "./minimapSource";

const expectAt = (p: { u: number; v: number }, u: number, v: number) => {
  expect(p.u).toBeCloseTo(u, 6);
  expect(p.v).toBeCloseTo(v, 6);
};

describe("worldToMap", () => {
  it("puts the world centre in the middle of the map", () => {
    expectAt(worldToMap(0, 0, 30, 200), 100, 100);
  });

  it("draws north (-z) at the top and east (+x) on the right", () => {
    expectAt(worldToMap(0, -15, 30, 200), 100, 50);
    expectAt(worldToMap(0, 15, 30, 200), 100, 150);
    expectAt(worldToMap(15, 0, 30, 200), 150, 100);
    expectAt(worldToMap(-15, 0, 30, 200), 50, 100);
  });

  it("maps the bounds onto the edge ring", () => {
    expectAt(worldToMap(0, -30, 30, 200), 100, 0);
    expectAt(worldToMap(30, 0, 30, 200), 200, 100);
  });

  it("leaves points inside the bounds where they are", () => {
    expectAt(worldToMap(10, -10, 30, 200), 100 + 100 / 3, 100 - 100 / 3);
  });

  it("pins points beyond the bounds to the edge ring, in their direction", () => {
    expectAt(worldToMap(0, -90, 30, 200), 100, 0);
    expectAt(worldToMap(-400, 0, 30, 200), 0, 100);
    // A corner of the square play area lies outside the round map.
    const edge = 100 / Math.SQRT2;
    expectAt(worldToMap(30, 30, 30, 200), 100 + edge, 100 + edge);
    expectAt(worldToMap(-25, -25, 30, 200), 100 - edge, 100 - edge);
  });

  it("scales with the map size", () => {
    expectAt(worldToMap(15, 15, 30, 400), 300, 300);
    expectAt(worldToMap(0, -60, 30, 400), 200, 0);
  });
});

describe("roadFromRect", () => {
  it("runs a tall rect along z, its width becoming the road width", () => {
    expect(roadFromRect({ x1: -2, z1: -14, x2: 2, z2: -8 })).toEqual({ x1: 0, z1: -14, x2: 0, z2: -8, width: 4 });
  });

  it("runs a wide rect along x", () => {
    expect(roadFromRect({ x1: 8, z1: -2, x2: 26, z2: 2 })).toEqual({ x1: 8, z1: 0, x2: 26, z2: 0, width: 4 });
  });

  it("covers a square plaza with a single strip", () => {
    expect(roadFromRect({ x1: -8, z1: -8, x2: 8, z2: 8 })).toEqual({ x1: 0, z1: -8, x2: 0, z2: 8, width: 16 });
  });
});

describe("markAt", () => {
  const place = (id: string): MinimapPlace => ({ id, label: id, x: 0, z: 0, state: "available" });
  const marks: MapMark[] = [{ place: place("inn"), u: 50, v: 50 }, { place: place("hall"), u: 62, v: 50 }];

  it("finds the mark nearest the pointer", () => {
    expect(markAt(marks, 58, 51, 11)?.place.id).toBe("hall");
    expect(markAt(marks, 54, 49, 11)?.place.id).toBe("inn");
  });

  it("finds nothing when no mark is within the radius", () => {
    expect(markAt(marks, 50, 70, 11)).toBeUndefined();
    expect(markAt([], 50, 50, 11)).toBeUndefined();
  });
});
