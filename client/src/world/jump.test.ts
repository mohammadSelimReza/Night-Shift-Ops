import { describe, it, expect } from "vitest";
import { createJump } from "./jump";

const run = (jump: ReturnType<typeof createJump>, seconds: number, dt = 1 / 60) => {
  let peak = 0;
  for (let t = 0; t < seconds; t += dt) peak = Math.max(peak, jump.update(dt));
  return peak;
};

describe("jump", () => {
  it("rises and lands back on the ground", () => {
    const jump = createJump();
    expect(jump.start()).toBe(true);
    const peak = run(jump, 1);
    expect(peak).toBeGreaterThan(0.6);
    expect(jump.update(1 / 60)).toBe(0);
    expect(jump.airborne()).toBe(false);
  });

  it("cannot jump again while in the air", () => {
    const jump = createJump();
    jump.start();
    jump.update(0.1);
    expect(jump.start()).toBe(false);
  });
});
