import { describe, it, expect } from "vitest";
import path from "node:path";
import { loadQuests } from "./loadQuests";

const root = path.resolve(import.meta.dirname, "../..");
const quests = () => loadQuests(path.join(root, "content/linux-town"), path.join(root, "sandbox/quests"));
const townHall = () => quests().find((q) => q.id === "town-hall")!;

describe("Linux Town content", () => {
  it("loads", () => {
    expect(quests().length).toBeGreaterThan(0);
  });

  it("town-hall has the 4 objectives in order", () => {
    expect(townHall().objectives.map((o) => o.id)).toEqual(["groups", "aria-bram", "chen", "passwords"]);
  });

  it("teaches with at least two questions and the passwd visual", () => {
    const teach = townHall().teach;
    expect(teach.filter((b) => b.choice).length).toBeGreaterThanOrEqual(2);
    expect(teach.some((b) => b.visual === "passwd-line")).toBe(true);
  });

  it("worked-example hint uses a different case", () => {
    expect(townHall().hints[2]).not.toMatch(/aria|bram|chen/);
  });

  it("reveal hint shows useradd", () => {
    expect(townHall().hints[3]).toMatch(/useradd/);
  });
});
