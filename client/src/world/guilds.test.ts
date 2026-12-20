import { describe, it, expect } from "vitest";
import { GUILDS, guildProgress, isUnlocked, lockReason } from "./guilds";
import type { Quest } from "../../../shared/quest";
import type { SaveState } from "../../../shared/protocol";

const q = (id: string, guild: string) => ({ id, guild } as Quest);
const quests = [q("a", "sysadmin"), q("b", "sysadmin")];
const save = (status: Record<string, string>): SaveState => ({
  xp: 0, quests: Object.fromEntries(Object.entries(status).map(([id, s]) => [id, { status: s as never, objectivesDone: [], hintLevel: 0 }])),
});

describe("guilds", () => {
  it("lists the six guilds in course order, starting with System Administration", () => {
    expect(GUILDS.map((g) => g.id)).toEqual(["sysadmin", "networking", "docker", "aws", "iac", "kubernetes"]);
  });

  it("counts finished quests per guild", () => {
    expect(guildProgress(quests, save({ a: "done", b: "active" }), "sysadmin")).toEqual({ done: 1, total: 2, ratio: 0.5 });
    expect(guildProgress(quests, save({}), "docker")).toEqual({ done: 0, total: 0, ratio: 0 });
  });

  it("opens System Administration and keeps the rest locked until the previous guild is complete and has content", () => {
    expect(isUnlocked(quests, save({}), "sysadmin")).toBe(true);
    expect(isUnlocked(quests, save({}), "networking")).toBe(false);
    expect(lockReason(quests, save({}), "networking")).toBe("Opens after System Administration");
    expect(isUnlocked(quests, save({ a: "done", b: "done" }), "networking")).toBe(false);
    expect(lockReason(quests, save({ a: "done", b: "done" }), "networking")).toBe("Coming soon");
  });
});
