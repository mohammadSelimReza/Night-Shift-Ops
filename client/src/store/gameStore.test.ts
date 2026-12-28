import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientMsg, QuestProgress, SaveState, ServerMsg } from "../../../shared/protocol";
import type { Quest } from "../../../shared/quest";
import type { GameClient } from "../net/gameClient";
import { createGameStore } from "./gameStore";

vi.mock("../sfx", () => ({ sfx: { tick: vi.fn(), complete: vi.fn(), blip: vi.fn() } }));

const quest: Quest = {
  id: "demo", region: "town", guild: "sysadmin", title: "Demo", giver: { id: "npc", name: "NPC" },
  building: "hall", teach: [{ speaker: "NPC", text: "Hello" }], objectives: [{ id: "one", label: "One" }],
  hints: ["nudge", "hint", "example", "reveal"], rewards: { xp: 100 }, revealCostXp: 10, clue: "clue",
};

function setup(world?: string, status: QuestProgress["status"] = "active") {
  const listeners = new Set<(message: ServerMsg) => void>();
  const sent: ClientMsg[] = [];
  const client: GameClient = {
    send: (message) => sent.push(message),
    subscribe: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
  };
  const emit = (message: ServerMsg) => listeners.forEach((cb) => cb(message));
  const store = createGameStore(client);
  const save: SaveState = {
    xp: 20,
    ...(world === undefined ? {} : { world }),
    quests: {
      demo: { status, objectivesDone: [], hintLevel: 0 },
      other: { status: "done", objectivesDone: ["finished"], hintLevel: 2 },
    },
  };
  emit({ t: "state", save, quests: [quest] });
  return { store, emit, save, sent };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("gameStore progress", () => {
  const updates: { message: ServerMsg; patch: Partial<QuestProgress>; xp: number }[] = [
    { message: { t: "objectives", questId: "demo", status: { one: true } }, patch: { objectivesDone: ["one"] }, xp: 20 },
    { message: { t: "hint", questId: "demo", level: 1, text: "nudge", source: "script" }, patch: { hintLevel: 1 }, xp: 20 },
    { message: { t: "questComplete", questId: "demo", xpGained: 100, clue: "clue" }, patch: { status: "done" }, xp: 120 },
  ];

  it.each(updates)("preserves saved world on $message.t", ({ message, patch, xp }) => {
    const { store, emit, save } = setup("guild-hall");
    emit(message);
    expect(store.getState().save).toEqual({
      ...save, xp, quests: { ...save.quests, demo: { ...save.quests.demo, ...patch } },
    });
    expect(save.quests.demo).toEqual({ status: "active", objectivesDone: [], hintLevel: 0 });
  });

  it("preserves saved world when starting a quest", () => {
    const { store, save, sent } = setup("guild-hall", "available");
    store.talkTo("npc");
    expect(sent).toEqual([{ t: "startQuest", questId: "demo" }]);
    expect(store.getState().save).toEqual({
      ...save, quests: { ...save.quests, demo: { ...save.quests.demo, status: "teaching" } },
    });
  });

  it("preserves the current world when completing teaching", () => {
    const { store, save, sent } = setup("guild-hall", "teaching");
    store.talkTo("npc");
    store.enterWorld("town-square");
    store.dialogue({ type: "next" });
    expect(sent).toEqual([
      { t: "startQuest", questId: "demo" }, { t: "enterWorld", world: "town-square" },
      { t: "teachDone", questId: "demo" },
    ]);
    expect(store.getState().save).toEqual({
      ...save, world: "town-square", quests: { ...save.quests, demo: { ...save.quests.demo, status: "active" } },
    });
  });

  it("does not add a world to a legacy save without one", () => {
    const { store, emit, save } = setup();
    emit({ t: "objectives", questId: "demo", status: { one: true } });
    expect(store.getState().save).toEqual({
      ...save, quests: { ...save.quests, demo: { ...save.quests.demo, objectivesDone: ["one"] } },
    });
    expect(store.getState().save).not.toHaveProperty("world");
  });
});
