import { useSyncExternalStore } from "react";
import type { ObjectiveStatus, QuestProgress, SaveState, ServerMsg } from "../../../shared/protocol";
import type { Quest } from "../../../shared/quest";
import type { GameClient } from "../net/gameClient";
import { dialogueReducer, startDialogue, type DialogueAction, type DialogueState } from "../hud/dialogueReducer";
import { sfx } from "../sfx";

export interface Toast { id: number; text: string; kind: "tick" | "xp" | "clue" | "info" }

export interface GameView {
  save: SaveState;
  quests: Quest[];
  objectives: Record<string, ObjectiveStatus>;
  machine: "ready" | "restarting" | "error";
  machineMessage?: string;
  lastHint?: { level: number; text: string; source: "script" | "ai" };
  hintOpen: boolean;
  hintIndex: number;
  aiHints: Record<string, Record<number, string>>;
  lastEvent?: ServerMsg;
  dialogue: DialogueState | null;
  terminalOpen: boolean;
  justCompleted?: string;
  toasts: Toast[];
}

export interface GameStoreApi {
  getState(): GameView;
  subscribe(cb: (s: GameView) => void): () => void;
  talkTo(npcId: string): void;
  requestHint(): void;
  toggleHints(): void;
  cycleHint(delta: number): void;
  dialogue(action: DialogueAction): void;
  closeDialogue(): void;
  enterWorld(world: string): void;
  notify(text: string): void;
  setTerminalOpen(open: boolean): void;
  restoreMachine(): void;
}

let toastId = 0;

export function createGameStore(client: GameClient): GameStoreApi {
  let state: GameView = {
    save: { xp: 0, quests: {} }, quests: [], objectives: {}, machine: "ready",
    dialogue: null, terminalOpen: false, toasts: [], hintOpen: false, hintIndex: 0, aiHints: {},
  };
  const listeners = new Set<(s: GameView) => void>();
  const set = (patch: Partial<GameView>) => {
    state = { ...state, ...patch };
    listeners.forEach((cb) => cb(state));
  };

  const toast = (text: string, kind: Toast["kind"], ms = 3500) => {
    const t = { id: ++toastId, text, kind };
    set({ toasts: [...state.toasts, t] });
    setTimeout(() => set({ toasts: state.toasts.filter((x) => x.id !== t.id) }), ms);
  };
  const quest = (id: string) => state.quests.find((q) => q.id === id);
  const progress = (id: string) => state.save.quests[id];
  const withProgress = (id: string, patch: Partial<QuestProgress>, xp = state.save.xp): SaveState =>
    ({ ...state.save, xp, quests: { ...state.save.quests, [id]: { ...progress(id), ...patch } } });
  const activeQuestId = () => Object.keys(state.save.quests).find((k) => progress(k).status === "active");

  client.subscribe((m) => {
    set({ lastEvent: m });
    switch (m.t) {
      case "state": {
        const objectives = Object.fromEntries(
          Object.entries(m.save.quests).map(([id, p]) => [id, Object.fromEntries(p.objectivesDone.map((o) => [o, true]))]),
        );
        set({ save: m.save, quests: m.quests, objectives });
        break;
      }
      case "objectives": {
        const before = state.objectives[m.questId] ?? {};
        const q = quest(m.questId);
        for (const o of Object.keys(m.status).filter((o) => m.status[o] && !before[o])) {
          toast(`✔ ${q?.objectives.find((x) => x.id === o)?.label ?? o}`, "tick");
          sfx.tick();
        }
        const done = Object.keys(m.status).filter((o) => m.status[o]);
        set({ objectives: { ...state.objectives, [m.questId]: m.status }, save: withProgress(m.questId, { objectivesDone: done }) });
        break;
      }
      case "questComplete":
        sfx.complete();
        set({ save: withProgress(m.questId, { status: "done" }, state.save.xp + m.xpGained), justCompleted: m.questId });
        toast(`+${m.xpGained} XP — ${quest(m.questId)?.title ?? "Quest"} complete`, "xp", 5000);
        toast(m.clue, "clue", 12000);
        break;
      case "hint": {
        const aiHints = m.source === "ai"
          ? { ...state.aiHints, [m.questId]: { ...state.aiHints[m.questId], [m.level]: m.text } }
          : state.aiHints;
        set({
          lastHint: { level: m.level, text: m.text, source: m.source },
          aiHints,
          hintOpen: true,
          hintIndex: m.level - 1,
          save: withProgress(m.questId, { hintLevel: m.level }),
        });
        break;
      }
      case "machine":
        set({ machine: m.state, machineMessage: m.message });
        break;
    }
  });

  return {
    getState: () => state,
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    talkTo(npcId) {
      const q = state.quests.find((x) => x.giver.id === npcId && progress(x.id));
      if (!q) return;
      const status = progress(q.id).status;
      if (status === "available" || status === "teaching") {
        client.send({ t: "startQuest", questId: q.id });
        set({ dialogue: startDialogue(q.id, q.teach), save: withProgress(q.id, { status: "teaching" }), justCompleted: undefined });
        sfx.blip();
      } else if (status === "active") set({ terminalOpen: true });
      else toast(`${q.giver.name}: Thank you, Keeper. The town is safer.`, "info");
    },
    requestHint() {
      const id = activeQuestId();
      if (id) client.send({ t: "hint", questId: id });
      else toast("Pip: nothing to hint at yet. Look for a glowing marker!", "info");
    },
    toggleHints: () => set({ hintOpen: !state.hintOpen }),
    cycleHint(delta) {
      const id = activeQuestId();
      const unlocked = id ? progress(id).hintLevel : 0;
      if (unlocked > 0) set({ hintIndex: (state.hintIndex + delta + unlocked) % unlocked });
    },
    dialogue(action) {
      if (!state.dialogue) return;
      const next = dialogueReducer(state.dialogue, action);
      if (!next.done) return set({ dialogue: next });
      client.send({ t: "teachDone", questId: next.questId });
      set({ dialogue: null, terminalOpen: true, save: withProgress(next.questId, { status: "active" }) });
    },
    closeDialogue: () => set({ dialogue: null }),
    enterWorld(world) {
      client.send({ t: "enterWorld", world });
      set({ save: { ...state.save, world } });
    },
    notify: (text) => toast(text, "info"),
    setTerminalOpen: (open) => set({ terminalOpen: open }),
    restoreMachine: () => client.send({ t: "restoreMachine" }),
  };
}

export const useGameStore = (store: GameStoreApi): GameView => useSyncExternalStore(store.subscribe, store.getState);
