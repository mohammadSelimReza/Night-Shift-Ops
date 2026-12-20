import fs from "node:fs";
import path from "node:path";
import { startServer } from "./app";
import { DockerMachine } from "./machine/containerManager";
import { chat, isAiConfigured } from "./ai/provider";
import { buildHintMessages } from "./ai/hintPrompt";

const root = path.resolve(import.meta.dirname, "..");
if (fs.existsSync(path.join(root, ".env"))) process.loadEnvFile(path.join(root, ".env"));
const { port } = await startServer({
  port: Number(process.env.PORT ?? 7200),
  host: "127.0.0.1",
  machine: new DockerMachine({ name: process.env.DQ_CONTAINER || "dq-player" }),
  contentDir: path.join(root, "content/linux-town"),
  sandboxQuestDir: path.join(root, "sandbox/quests"),
  savePath: path.resolve(root, process.env.DQ_SAVE || "data/save.json"),
  staticDir: path.join(root, "client/dist"),
  aiHint: isAiConfigured() ? (input) => chat(buildHintMessages(input)) : undefined,
});
console.log(`DevOps Quest → http://localhost:${port}  (AI hints: ${isAiConfigured() ? "on" : "off"})`);
