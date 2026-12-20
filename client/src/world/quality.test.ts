import { describe, it, expect } from "vitest";
import { QUALITY, nextQuality } from "./quality";

describe("quality presets", () => {
  it("get cheaper from high to low", () => {
    expect(QUALITY.high.shadowMapSize).toBeGreaterThan(QUALITY.low.shadowMapSize);
    expect(QUALITY.low.ao).toBe(false);
    expect(QUALITY.high.ao).toBe(true);
  });
  it("cycles low → medium → high → low", () => {
    expect([nextQuality("low"), nextQuality("medium"), nextQuality("high")]).toEqual(["medium", "high", "low"]);
  });
});
