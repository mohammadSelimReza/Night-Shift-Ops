/** Region 1 ranks, each with the XP needed to reach it (ascending). */
const RANKS: readonly { name: string; floor: number }[] = [
  { name: "Apprentice", floor: 0 },
  { name: "Operator", floor: 250 },
  { name: "Sysadmin", floor: 600 },
  { name: "Engineer", floor: 1100 },
  { name: "Architect", floor: 1800 },
];

export interface Rank {
  name: string;
  index: number;
  floor: number;
  /** XP needed for the next rank; null at the top rank. */
  next: number | null;
  /** 0..1 of the way from `floor` to `next`; 1 at the top rank. */
  progress: number;
}

const nonNegative = (xp: number): number => (xp > 0 ? xp : 0); // also maps NaN to 0

export function rankFor(xp: number): Rank {
  const x = nonNegative(xp);
  const index = RANKS.filter((r) => x >= r.floor).length - 1;
  const { name, floor } = RANKS[index];
  const next = RANKS[index + 1]?.floor ?? null;
  return { name, index, floor, next, progress: next === null ? 1 : (x - floor) / (next - floor) };
}

/** "XP 120 / 250" toward the next rank; just "XP 2100" at the top rank. */
export function xpLabel(xp: number): string {
  const { next } = rankFor(xp);
  return next === null ? `XP ${nonNegative(xp)}` : `XP ${nonNegative(xp)} / ${next}`;
}
