import path from "node:path";
import { startServer } from "./app";
import { DockerMachine } from "./machine/containerManager";

const root = path.resolve(import.meta.dirname, "..");
const { port } = await startServer({
  port: Number(process.env.PORT ?? 7200),
  host: "127.0.0.1",
  machine: new DockerMachine(),
  contentDir: path.join(root, "content/linux-town"),
  sandboxQuestDir: path.join(root, "sandbox/quests"),
  savePath: path.join(root, "data/save.json"),
  staticDir: path.join(root, "client/dist"),
});
console.log(`DevOps Quest → http://localhost:${port}`);
