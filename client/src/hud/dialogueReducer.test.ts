import { describe, it, expect } from "vitest";
import { dialogueReducer, startDialogue } from "./dialogueReducer";
import type { TeachBeat } from "../../../shared/quest";

const beats: TeachBeat[] = [
  { speaker: "M", text: "one" },
  { speaker: "M", text: "two", choice: { prompt: "?", options: [
    { text: "right", correct: true, feedback: "yes" },
    { text: "wrong", correct: false, feedback: "no" },
  ] } },
  { speaker: "M", text: "three" },
];
const at = (beat: number) => ({ ...startDialogue("q", beats), beat });

describe("dialogueReducer", () => {
  it("advances through plain beats", () => {
    expect(dialogueReducer(startDialogue("q", beats), { type: "next" }).beat).toBe(1);
  });

  it("blocks on a question until it is answered", () => {
    expect(dialogueReducer(at(1), { type: "next" }).beat).toBe(1);
  });

  it("a wrong answer shows feedback and keeps blocking until retry", () => {
    const wrong = dialogueReducer(at(1), { type: "pick", index: 1 });
    expect(wrong.picked).toBe(1);
    expect(dialogueReducer(wrong, { type: "next" }).beat).toBe(1);
    expect(dialogueReducer(wrong, { type: "retry" }).picked).toBeUndefined();
  });

  it("a correct answer unblocks", () => {
    const right = dialogueReducer(at(1), { type: "pick", index: 0 });
    expect(dialogueReducer(right, { type: "next" })).toMatchObject({ beat: 2, picked: undefined });
  });

  it("is done after the last beat", () => {
    expect(dialogueReducer(at(2), { type: "next" }).done).toBe(true);
  });
});
