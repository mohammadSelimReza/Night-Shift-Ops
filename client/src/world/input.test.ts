import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { pickGroundPoint } from "./input";

const camera = () => {
  const c = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  c.position.set(0, 14, 14);
  c.lookAt(0, 0, 0);
  c.updateMatrixWorld();
  return c;
};

describe("pickGroundPoint", () => {
  it("maps the screen centre to the point the camera looks at", () => {
    const p = pickGroundPoint({ x: 0, y: 0 }, camera())!;
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(0);
  });

  it("maps the lower half of the screen closer to the camera", () => {
    expect(pickGroundPoint({ x: 0, y: -0.5 }, camera())!.z).toBeGreaterThan(0);
  });

  it("returns null when the ray never meets the ground", () => {
    const up = camera();
    up.lookAt(0, 20, 0);
    up.updateMatrixWorld();
    expect(pickGroundPoint({ x: 0, y: 0 }, up)).toBeNull();
  });
});
