import { describe, it, expect } from "vitest";
import { Session } from "./session";
import { testQuest } from "./testQuest";

const fresh = () => new Session([testQuest()], { xp: 0, quests: {} });

describe("Session", () => {
  it("makes the first quest available", () => {
    expect(fresh().snapshot().quests["town-hall"].status).toBe("available");
  });

  it("moves available → teaching → active", () => {
    const s = fresh();
    expect(s.startQuest("town-hall").status).toBe("teaching");
    s.teachDone("town-hall");
    expect(s.activeQuestId()).toBe("town-hall");
  });

  it("only ever ticks objectives forward", () => {
    const s = fresh();
    s.startQuest("town-hall"); s.teachDone("town-hall");
    expect(s.applyObjectives("town-hall", { a: true, b: false }).newlyDone).toEqual(["a"]);
    s.applyObjectives("town-hall", { a: false, b: false });
    expect(s.snapshot().quests["town-hall"].objectivesDone).toEqual(["a"]);
  });

  it("completes once and awards XP once", () => {
    const s = fresh();
    s.startQuest("town-hall"); s.teachDone("town-hall");
    const first = s.applyObjectives("town-hall", { a: true, b: true });
    const again = s.applyObjectives("town-hall", { a: true, b: true });
    expect(first).toMatchObject({ completed: true, xpGained: 100 });
    expect(again).toMatchObject({ completed: false, xpGained: 0 });
    expect(s.snapshot()).toMatchObject({ xp: 100, quests: { "town-hall": { status: "done" } } });
    expect(s.activeQuestId()).toBeNull();
  });

  it("climbs the hint ladder 1→4 and charges the reveal once", () => {
    const s = new Session([testQuest()], { xp: 50, quests: {} });
    s.startQuest("town-hall"); s.teachDone("town-hall");
    const levels = [1, 2, 3, 4, 4].map(() => s.nextHint("town-hall"));
    expect(levels.map((h) => h.level)).toEqual([1, 2, 3, 4, 4]);
    expect(levels[0].text).toBe("nudge");
    expect(levels.map((h) => h.xpCost)).toEqual([0, 0, 0, 20, 0]);
    expect(s.snapshot().xp).toBe(30);
  });

  it("never lets XP go below zero", () => {
    const s = fresh();
    s.startQuest("town-hall"); s.teachDone("town-hall");
    for (let i = 0; i < 4; i++) s.nextHint("town-hall");
    expect(s.snapshot().xp).toBe(0);
  });

  it("restores the same progress from a saved snapshot", () => {
    const s = fresh();
    s.startQuest("town-hall"); s.teachDone("town-hall");
    s.applyObjectives("town-hall", { a: true });
    s.nextHint("town-hall");
    const restored = new Session([testQuest()], structuredClone(s.snapshot()));
    expect(restored.activeQuestId()).toBe("town-hall");
    expect(restored.snapshot().quests["town-hall"]).toEqual({ status: "active", objectivesDone: ["a"], hintLevel: 1 });
  });
});
