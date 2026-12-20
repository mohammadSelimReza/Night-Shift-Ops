import { describe, it, expect } from "vitest";
import { journal } from "./journal";
import type { Quest } from "../../../shared/quest";

const quest = (id: string, title: string) => ({ id, title, guild: "sysadmin", objectives: [{ id: "a", label: "A" }, { id: "b", label: "B" }] } as unknown as Quest);

describe("journal", () => {
  it("lists every guild with its lock state and progress, and each quest with its objectives", () => {
    const rows = journal([quest("q1", "New Faces")], { xp: 100, quests: { q1: { status: "active", objectivesDone: ["a"], hintLevel: 0 } } });
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ id: "sysadmin", locked: null, done: 0, total: 1 });
    expect(rows[0].quests[0]).toMatchObject({ title: "New Faces", status: "active", objectivesDone: 1, objectives: 2 });
    expect(rows[1]).toMatchObject({ id: "networking", locked: "Opens after System Administration", quests: [] });
  });

  it("marks quests not yet offered as locked", () => {
    expect(journal([quest("q1", "New Faces")], { xp: 0, quests: {} })[0].quests[0].status).toBe("locked");
  });
});
