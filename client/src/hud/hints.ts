/** Unlocked hints in ladder order; AI-written text replaces the scripted one where we have it. */
export const hintHistory = (hints: readonly string[], level: number, aiTexts: Record<number, string>): string[] =>
  hints.slice(0, level).map((text, i) => aiTexts[i + 1] ?? text);

export const cycle = (index: number, delta: number, count: number): number => (index + delta + count) % count;
