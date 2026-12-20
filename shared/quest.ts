// Quest content schema. Quests are YAML files; this is the single source of truth for their shape.
import { z } from "zod";

export const TeachBeatSchema = z.object({
  speaker: z.string(),
  text: z.string(),
  visual: z.enum(["passwd-line", "group-line", "none"]).optional(),
  choice: z
    .object({
      prompt: z.string(),
      options: z.array(z.object({ text: z.string(), correct: z.boolean(), feedback: z.string() })).min(2),
    })
    .optional(),
});

export const ObjectiveSchema = z.object({ id: z.string().regex(/^[a-z0-9-]+$/), label: z.string() });

export const QuestSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  guild: z.string().default("sysadmin"),
  title: z.string(),
  giver: z.object({ id: z.string(), name: z.string() }),
  building: z.string(),
  teach: z.array(TeachBeatSchema).min(1),
  objectives: z.array(ObjectiveSchema).min(1),
  // Pip's ladder: nudge → hint → worked example (different case) → reveal.
  hints: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  rewards: z.object({ xp: z.number().int().nonnegative() }),
  revealCostXp: z.number().int().nonnegative(),
  clue: z.string(),
});

export type TeachBeat = z.infer<typeof TeachBeatSchema>;
export type Objective = z.infer<typeof ObjectiveSchema>;
export type Quest = z.infer<typeof QuestSchema>;
