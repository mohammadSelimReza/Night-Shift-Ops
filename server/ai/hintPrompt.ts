import type { Objective, Quest } from "../../shared/quest";
import type { ChatMessage } from "./provider";

export interface HintInput {
  quest: Quest;
  level: 1 | 2 | 3;
  openObjectives: Objective[];
  recentCommands: string[];
  recentOutput: string;
}

const LEVEL_RULES: Record<HintInput["level"], string> = {
  1: "Level 1 (nudge): point at WHAT to look at or think about. No command names.",
  2: "Level 2 (hint): name the tool and the flag family that helps. Never write a complete command for an open objective.",
  3: "Level 3 (worked example): show a short example on a different user or group than the quest uses, so the player must adapt it.",
};

export function buildHintMessages(input: HintInput): ChatMessage[] {
  const system = [
    `You are Pip, a small lantern spirit helping a learner in a Linux RPG. The quest giver is ${input.quest.giver.name}.`,
    LEVEL_RULES[input.level],
    "At levels 1 and 2 never output a complete command that solves an open objective.",
    "Base the hint on the learner's actual commands and errors. Max 3 short sentences. Warm, plain English. No markdown headings.",
    `Reference hint for this level (adapt it to what the learner did): ${input.quest.hints[input.level - 1]}`,
  ].join("\n");
  const user = [
    `Quest: ${input.quest.title}`,
    `Still open:\n${input.openObjectives.map((o) => `- ${o.label}`).join("\n") || "- (none)"}`,
    `Recent commands:\n${input.recentCommands.map((c) => `$ ${c}`).join("\n") || "(none yet)"}`,
    `Recent terminal output (tail):\n${input.recentOutput || "(none)"}`,
  ].join("\n\n");
  return [{ role: "system", content: system }, { role: "user", content: user }];
}
