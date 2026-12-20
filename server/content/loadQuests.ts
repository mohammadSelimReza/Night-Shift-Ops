import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { QuestSchema, type Quest } from "../../shared/quest";

const MAX_BEAT_LINES = 3;

/** Load and validate every quest YAML in `dir` (sorted by file name). Throws on the first problem. */
export function loadQuests(dir: string, sandboxQuestDir: string): Quest[] {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort();
  return files.map((file) => {
    const where = path.join(dir, file);
    const parsed = QuestSchema.safeParse(YAML.parse(fs.readFileSync(where, "utf8")));
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`${where}: ${issues}`);
    }
    const quest = parsed.data;
    quest.teach.forEach((beat, i) => {
      if (beat.text.trim().split("\n").length > MAX_BEAT_LINES)
        throw new Error(`${where}: teach beat ${i} has more than ${MAX_BEAT_LINES} lines`);
    });
    for (const o of quest.objectives) {
      const script = path.join(sandboxQuestDir, quest.id, "checks", `${o.id}.sh`);
      if (!fs.existsSync(script)) throw new Error(`${where}: missing check script ${script}`);
    }
    return quest;
  });
}
