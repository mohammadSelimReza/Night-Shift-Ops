import type { Quest } from "../../../shared/quest";
import type { QuestProgress, SaveState } from "../../../shared/protocol";
import { GUILDS, guildProgress, lockReason } from "../world/guilds";

export interface JournalQuest { id: string; title: string; status: QuestProgress["status"] | "locked"; objectivesDone: number; objectives: number }
export interface JournalGuild { id: string; name: string; topics: string; colour: string; locked: string | null; done: number; total: number; quests: JournalQuest[] }

export function journal(quests: Quest[], save: SaveState): JournalGuild[] {
  return GUILDS.map((g) => {
    const p = guildProgress(quests, save, g.id);
    return {
      id: g.id, name: g.name, topics: g.topics, colour: g.colour,
      locked: lockReason(quests, save, g.id), done: p.done, total: p.total,
      quests: quests.filter((q) => q.guild === g.id).map((q) => {
        const progress = save.quests[q.id];
        return { id: q.id, title: q.title, status: progress?.status ?? "locked", objectivesDone: progress?.objectivesDone.length ?? 0, objectives: q.objectives.length };
      }),
    };
  });
}
