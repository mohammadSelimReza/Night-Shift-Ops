import type { Quest } from "../../shared/quest";

export const testQuest = (over: Partial<Quest> = {}): Quest => ({
  id: "town-hall",
  region: "linux-town",
  guild: "sysadmin",
  title: "New Faces",
  giver: { id: "mayor", name: "Mayor Odessa" },
  building: "town-hall",
  teach: [{ speaker: "Mayor Odessa", text: "Hello." }],
  objectives: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
  hints: ["nudge", "hint", "example", "reveal"],
  rewards: { xp: 100 },
  revealCostXp: 20,
  clue: "A clue.",
  ...over,
});
