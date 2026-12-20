export const CHARACTERS = ["Knight", "Rogue", "Barbarian", "Rogue_Hooded", "Mage"] as const;

const KEY = "dq.character";

export const nextCharacter = (current: string): string => {
  const i = CHARACTERS.indexOf(current as (typeof CHARACTERS)[number]);
  return CHARACTERS[(i + 1) % CHARACTERS.length];
};

export function savedCharacter(): string {
  try { return localStorage.getItem(KEY) ?? CHARACTERS[0]; } catch { return CHARACTERS[0]; }
}

export function saveCharacter(name: string): void {
  try { localStorage.setItem(KEY, name); } catch { /* private mode: choice lasts this visit */ }
}
