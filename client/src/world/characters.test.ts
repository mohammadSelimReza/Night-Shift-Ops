import { describe, it, expect } from "vitest";
import { CHARACTERS, nextCharacter } from "./characters";

describe("character choice", () => {
  it("cycles through every adventurer and wraps", () => {
    let c: string = CHARACTERS[0];
    const seen = new Set<string>();
    for (let i = 0; i < CHARACTERS.length; i++) { seen.add(c); c = nextCharacter(c); }
    expect(seen.size).toBe(CHARACTERS.length);
    expect(c).toBe(CHARACTERS[0]);
  });

  it("starts over from the first for an unknown name", () => {
    expect(nextCharacter("Nobody")).toBe(CHARACTERS[0]);
  });
});
