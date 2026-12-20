import { describe, it, expect } from "vitest";
import { LANDMARK_SITES, PAVED, facingCentre, toWorld, insideRect } from "./layout";

describe("town layout", () => {
  it("places all 7 quest landmarks", () => {
    expect(LANDMARK_SITES.map((s) => s.id).sort()).toEqual(
      ["archives", "keymakers-guild", "power-station", "records-office", "town-hall", "watchtower", "welcome-inn"],
    );
  });

  it("turns every landmark to face the square", () => {
    for (const s of LANDMARK_SITES) {
      const front = toWorld({ x: 0, z: 1 }, s);
      const back = toWorld({ x: 0, z: -1 }, s);
      expect(Math.hypot(front.x, front.z)).toBeLessThan(Math.hypot(back.x, back.z));
    }
  });

  it("keeps landmark centres off the paved square and roads", () => {
    for (const s of LANDMARK_SITES) expect(PAVED.some((r) => insideRect(s.x, s.z, r))).toBe(false);
  });

  it("facingCentre points local +z at the origin", () => {
    expect(facingCentre(0, -10)).toBeCloseTo(0);
    expect(Math.abs(facingCentre(0, 10))).toBeCloseTo(Math.PI);
  });
});
