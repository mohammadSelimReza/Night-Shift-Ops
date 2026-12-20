import fs from "node:fs";
import path from "node:path";
import { startServer } from "./app";
import { DockerMachine } from "./machine/containerManager";
import { chat, isAiConfigured } from "./ai/provider";
import { buildHintMessages } from "./ai/hintPrompt";

const root = path.resolve(import.meta.dirname, "..");
if (fs.existsSync(path.join(root, ".env"))) process.loadEnvFile(path.join(root, ".env"));
const PORT = Number(process.env.PORT ?? 7200);
const origins = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`, "http://127.0.0.1:7201", "http://localhost:7201"];
const extraOrigins = (process.env.DQ_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);

const { port } = await startServer({
  port: PORT,
  allowedOrigins: [...origins, ...extraOrigins],
  host: process.env.HOST || "127.0.0.1",
  machine: new DockerMachine({ name: process.env.DQ_CONTAINER || "dq-player" }),
  contentDir: path.join(root, "content/linux-town"),
  sandboxQuestDir: path.join(root, "sandbox/quests"),
  savePath: path.resolve(root, process.env.DQ_SAVE || "data/save.json"),
  staticDir: path.join(root, "client/dist"),
  aiHint: isAiConfigured() ? (input) => chat(buildHintMessages(input)) : undefined,
});
console.log(`DevOps Quest → http://localhost:${port}  (AI hints: ${isAiConfigured() ? "on" : "off"})`);
