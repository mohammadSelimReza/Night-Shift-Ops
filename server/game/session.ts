import type { Quest } from "../../shared/quest";
import type { ObjectiveStatus, QuestProgress, SaveState } from "../../shared/protocol";

const MAX_HINT_LEVEL = 4;

export class Session {
  private readonly state: SaveState;

  constructor(private readonly quests: Quest[], save: SaveState) {
    this.state = save;
    const first = quests[0];
    if (first && !this.state.quests[first.id]) this.state.quests[first.id] = { status: "available", objectivesDone: [], hintLevel: 0 };
  }

  startQuest(id: string): QuestProgress {
    const p = this.progress(id);
    if (p.status === "available") p.status = "teaching";
    return p;
  }

  teachDone(id: string): void {
    const p = this.progress(id);
    if (p.status === "teaching") p.status = "active";
  }

  applyObjectives(id: string, status: ObjectiveStatus): { newlyDone: string[]; completed: boolean; xpGained: number } {
    const p = this.progress(id);
    if (p.status !== "active") return { newlyDone: [], completed: false, xpGained: 0 };
    const newlyDone = Object.keys(status).filter((o) => status[o] && !p.objectivesDone.includes(o));
    p.objectivesDone.push(...newlyDone);
    const quest = this.quest(id);
    const completed = quest.objectives.every((o) => p.objectivesDone.includes(o.id));
    if (!completed) return { newlyDone, completed: false, xpGained: 0 };
    p.status = "done";
    this.state.xp += quest.rewards.xp;
    return { newlyDone, completed: true, xpGained: quest.rewards.xp };
  }

  nextHint(id: string): { level: number; text: string; xpCost: number } {
    const p = this.progress(id);
    const quest = this.quest(id);
    const firstReveal = p.hintLevel === MAX_HINT_LEVEL - 1;
    p.hintLevel = Math.min(p.hintLevel + 1, MAX_HINT_LEVEL);
    const xpCost = firstReveal ? quest.revealCostXp : 0;
    this.state.xp = Math.max(0, this.state.xp - xpCost);
    return { level: p.hintLevel, text: quest.hints[p.hintLevel - 1], xpCost };
  }

  setWorld(world: string): void {
    this.state.world = world;
  }

  activeQuestId(): string | null {
    return Object.entries(this.state.quests).find(([, p]) => p.status === "active")?.[0] ?? null;
  }

  quest(id: string): Quest {
    const q = this.quests.find((x) => x.id === id);
    if (!q) throw new Error(`Unknown quest ${id}`);
    return q;
  }

  snapshot(): SaveState {
    return this.state;
  }

  private progress(id: string): QuestProgress {
    this.quest(id);
    const p = this.state.quests[id];
    if (!p) throw new Error(`Quest ${id} is locked`);
    return p;
  }
}
