import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SaveStore } from "./saveStore";

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dq-")), "data", "save.json");

describe("SaveStore", () => {
  it("starts empty when there is no file", () => {
    expect(new SaveStore(tmp()).load()).toEqual({ xp: 0, quests: {} });
  });

  it("round-trips a save", () => {
    const file = tmp();
    const state = { xp: 40, quests: { q: { status: "active" as const, objectivesDone: ["a"], hintLevel: 2 } } };
    new SaveStore(file).save(state);
    expect(new SaveStore(file).load()).toEqual(state);
  });

  it("keeps the old save intact if a write is interrupted", () => {
    const file = tmp();
    const store = new SaveStore(file);
    store.save({ xp: 10, quests: {} });
    fs.writeFileSync(`${file}.tmp`, "{ broken");
    expect(store.load()).toEqual({ xp: 10, quests: {} });
  });
});
