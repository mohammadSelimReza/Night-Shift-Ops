import { describe, it, expect } from "vitest";
import path from "node:path";
import { loadQuests } from "./loadQuests";

const F = path.join(import.meta.dirname, "__fixtures__");
const SANDBOX = path.join(F, "sandbox");

describe("loadQuests", () => {
  it("loads a valid quest", () => {
    const quests = loadQuests(path.join(F, "valid"), SANDBOX);
    expect(quests).toHaveLength(1);
    expect(quests[0].id).toBe("demo");
    expect(quests[0].objectives.map((o) => o.id)).toEqual(["one", "two"]);
    expect(quests[0].hints).toHaveLength(4);
  });
  it("rejects missing hints (must be exactly 4)", () => {
    expect(() => loadQuests(path.join(F, "badhints"), SANDBOX)).toThrow(/hints/);
  });
  it("rejects a teach beat with 4 lines", () => {
    expect(() => loadQuests(path.join(F, "longbeat"), SANDBOX)).toThrow(/beat 0/);
  });
  it("rejects an objective without a check script", () => {
    expect(() => loadQuests(path.join(F, "nocheck"), SANDBOX)).toThrow(/demo\/checks\/three\.sh/);
  });
});
