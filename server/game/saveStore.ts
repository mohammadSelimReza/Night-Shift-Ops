import fs from "node:fs";
import path from "node:path";
import type { SaveState } from "../../shared/protocol";

export class SaveStore {
  constructor(private readonly file = "data/save.json") {}

  load(): SaveState {
    if (!fs.existsSync(this.file)) return { xp: 0, quests: {} };
    return JSON.parse(fs.readFileSync(this.file, "utf8"));
  }

  /** Write to a temp file, then rename: a crash mid-write never corrupts the real save. */
  save(state: SaveState): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
