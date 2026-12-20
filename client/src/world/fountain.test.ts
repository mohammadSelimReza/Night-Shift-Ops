import { describe, it, expect } from "vitest";
import { FOUNTAIN, GRAVITY, sprayLandingTime, sprayPoint } from "./fountain";

describe("sprayPoint", () => {
  it("starts at the spout height", () => {
    const p = sprayPoint(0, 2, 0.4, 2.7);
    expect(p.x).toBe(0);
    expect(p.y).toBe(2.7);
  });

  it("keeps a constant horizontal speed while gravity pulls it down", () => {
    const p = sprayPoint(0.5, 2, 0, 3);
    expect(p.x).toBeCloseTo(1, 10);
    expect(p.y).toBeCloseTo(3 - 0.5 * GRAVITY * 0.25, 10);
  });

  it("peaks at v·sin(angle)/g and is symmetric around the apex", () => {
    const speed = 3, angle = Math.PI / 3, height = 1;
    const vy = speed * Math.sin(angle);
    const apex = vy / GRAVITY;
    const top = sprayPoint(apex, speed, angle, height).y;
    expect(top).toBeCloseTo(height + (vy * vy) / (2 * GRAVITY), 10);
    expect(sprayPoint(apex - 0.1, speed, angle, height).y).toBeCloseTo(sprayPoint(apex + 0.1, speed, angle, height).y, 10);
    expect(sprayPoint(apex + 0.05, speed, angle, height).y).toBeLessThan(top);
  });

  it("goes straight up and down when launched vertically", () => {
    expect(sprayPoint(0.3, 2, Math.PI / 2, 0).x).toBeCloseTo(0, 10);
  });
});

describe("sprayLandingTime", () => {
  it("is when the arc comes down to the target height", () => {
    const t = sprayLandingTime(1.2, 0.3, 2.7, 0.6);
    expect(t).toBeGreaterThan(0);
    expect(sprayPoint(t, 1.2, 0.3, 2.7).y).toBeCloseTo(0.6, 10);
  });

  it("takes the falling crossing when a jet lands at its launch height", () => {
    const angle = Math.PI / 2.2;
    expect(sprayLandingTime(2, angle, 1, 1)).toBeCloseTo((2 * 2 * Math.sin(angle)) / GRAVITY, 10);
  });

  it("is NaN when the target is above the apex", () => {
    expect(sprayLandingTime(1, Math.PI / 2, 0, 5)).toBeNaN();
  });
});

describe("fountain layout", () => {
  const { stream, basin, bowl, pedestal, jet } = FOUNTAIN;

  it("drops every stream into the basin water, clear of the pedestal and the rim", () => {
    const t = sprayLandingTime(stream.speed, stream.angle, stream.y, basin.waterY);
    const r = stream.r + sprayPoint(t, stream.speed, stream.angle, stream.y).x;
    expect(r).toBeGreaterThan(pedestal.r + 0.4);
    expect(r).toBeLessThan(basin.waterR - 0.2);
  });

  it("lands the top jet inside the upper bowl", () => {
    for (const angle of [jet.minAngle, jet.maxAngle]) {
      const t = sprayLandingTime(jet.speed, angle, jet.y, bowl.waterY);
      const r = sprayPoint(t, jet.speed, angle, jet.y).x;
      expect(r).toBeGreaterThan(0.15);
      expect(r).toBeLessThan(bowl.waterR - 0.15);
    }
  });
});
