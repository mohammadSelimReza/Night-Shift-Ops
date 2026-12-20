import { describe, it, expect } from "vitest";
import { hintHistory, cycle } from "./hints";

const hints: [string, string, string, string] = ["nudge", "hint", "example", "reveal"];

describe("hint history", () => {
  it("lists the unlocked scripted hints, replacing any with the AI text received", () => {
    expect(hintHistory(hints, 3, { 2: "ai hint two" })).toEqual(["nudge", "ai hint two", "example"]);
  });

  it("is empty before the first hint", () => {
    expect(hintHistory(hints, 0, {})).toEqual([]);
  });
});

describe("cycle", () => {
  it("wraps around in both directions", () => {
    expect(cycle(2, 1, 3)).toBe(0);
    expect(cycle(0, -1, 3)).toBe(2);
  });
});
