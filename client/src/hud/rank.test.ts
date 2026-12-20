import { describe, expect, it } from "vitest";
import { rankFor, xpLabel } from "./rank";

describe("rankFor", () => {
  it("starts a new keeper as an Apprentice heading for Operator", () => {
    expect(rankFor(0)).toEqual({ name: "Apprentice", index: 0, floor: 0, next: 250, progress: 0 });
  });

  it("measures progress from the current rank's floor, not from zero", () => {
    expect(rankFor(120).progress).toBeCloseTo(0.48);
    expect(rankFor(700)).toMatchObject({ name: "Sysadmin", index: 2, floor: 600, next: 1100 });
    expect(rankFor(700).progress).toBeCloseTo(0.2);
  });

  it.each([
    [249, "Apprentice"],
    [250, "Operator"],
    [599, "Operator"],
    [600, "Sysadmin"],
    [1099, "Sysadmin"],
    [1100, "Engineer"],
    [1799, "Engineer"],
    [1800, "Architect"],
  ])("promotes exactly at the threshold: %i XP is %s", (xp, name) => {
    expect(rankFor(xp).name).toBe(name);
  });

  it("starts each new rank with an empty bar", () => {
    expect(rankFor(1100)).toEqual({ name: "Engineer", index: 3, floor: 1100, next: 1800, progress: 0 });
  });

  it("caps at Architect with no next rank and a full bar", () => {
    expect(rankFor(1800)).toEqual({ name: "Architect", index: 4, floor: 1800, next: null, progress: 1 });
    expect(rankFor(2100)).toEqual({ name: "Architect", index: 4, floor: 1800, next: null, progress: 1 });
  });

  it("treats negative or invalid xp as zero", () => {
    const apprentice = { name: "Apprentice", index: 0, floor: 0, next: 250, progress: 0 };
    expect(rankFor(-50)).toEqual(apprentice);
    expect(rankFor(Number.NaN)).toEqual(apprentice);
  });
});

describe("xpLabel", () => {
  it.each([
    [0, "XP 0 / 250"],
    [120, "XP 120 / 250"],
    [700, "XP 700 / 1100"],
  ])("shows %i XP against the next rank's threshold", (xp, label) => {
    expect(xpLabel(xp)).toBe(label);
  });

  it("drops the target once the top rank is reached", () => {
    expect(xpLabel(1800)).toBe("XP 1800");
    expect(xpLabel(2100)).toBe("XP 2100");
  });

  it("never shows negative xp", () => {
    expect(xpLabel(-20)).toBe("XP 0 / 250");
  });
});
