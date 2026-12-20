// Messages between browser and game server.
import type { Quest } from "./quest";

export type ObjectiveStatus = Record<string, boolean>;

export interface QuestProgress {
  status: "available" | "teaching" | "active" | "done";
  objectivesDone: string[];
  hintLevel: number;
}

export interface SaveState {
  xp: number;
  world?: string;
  quests: Record<string, QuestProgress>;
}

export type ClientMsg =
  | { t: "hello" }
  | { t: "startQuest"; questId: string }
  | { t: "teachDone"; questId: string }
  | { t: "hint"; questId: string }
  | { t: "restoreMachine" }
  | { t: "enterWorld"; world: string };

export type ServerMsg =
  | { t: "state"; save: SaveState; quests: Quest[] }
  | { t: "objectives"; questId: string; status: ObjectiveStatus }
  | { t: "questComplete"; questId: string; xpGained: number; clue: string }
  | { t: "hint"; questId: string; level: number; text: string; source: "script" | "ai" }
  | { t: "machine"; state: "ready" | "restarting" | "error"; message?: string };

// Terminal socket (/ws/terminal): client → server JSON; server → client raw output text.
export type TerminalClientMsg = { t: "in"; data: string } | { t: "resize"; cols: number; rows: number };
