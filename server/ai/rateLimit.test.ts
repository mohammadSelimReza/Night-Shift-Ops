import { describe, it, expect } from "vitest";
import { RateLimiter } from "./rateLimit";

describe("RateLimiter", () => {
  it("allows 6 calls per minute, then blocks until the window passes", () => {
    let now = 0;
    const limiter = new RateLimiter(6, () => now);
    expect(Array.from({ length: 7 }, () => limiter.allow())).toEqual([true, true, true, true, true, true, false]);
    now = 60_001;
    expect(limiter.allow()).toBe(true);
  });
});
