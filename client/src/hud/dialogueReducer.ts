import type { TeachBeat } from "../../../shared/quest";

export interface DialogueState {
  questId: string;
  beats: TeachBeat[];
  beat: number;
  picked?: number;
  done: boolean;
}

export type DialogueAction = { type: "next" } | { type: "pick"; index: number } | { type: "retry" };

export const startDialogue = (questId: string, beats: TeachBeat[]): DialogueState => ({ questId, beats, beat: 0, done: false });

export const isAnsweredCorrectly = (s: DialogueState): boolean => {
  const choice = s.beats[s.beat]?.choice;
  return !choice || (s.picked !== undefined && choice.options[s.picked].correct);
};

export function dialogueReducer(s: DialogueState, action: DialogueAction): DialogueState {
  switch (action.type) {
    case "pick":
      return s.picked === undefined ? { ...s, picked: action.index } : s;
    case "retry":
      return { ...s, picked: undefined };
    case "next":
      if (!isAnsweredCorrectly(s)) return s;
      if (s.beat === s.beats.length - 1) return { ...s, done: true };
      return { ...s, beat: s.beat + 1, picked: undefined };
  }
}
