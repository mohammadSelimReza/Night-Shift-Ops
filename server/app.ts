import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { WebSocketServer } from "ws";
import type { Machine } from "./machine/containerManager";
import { loadQuests } from "./content/loadQuests";
import { SaveStore } from "./game/saveStore";
import { Session } from "./game/session";
import { GameHub, type AiHint } from "./game/gameHub";
import { attachGameSocket } from "./net/gameSocket";
import { attachTerminalSocket } from "./net/terminalSocket";

export interface ServerOptions {
  port: number;
  host: string;
  machine: Machine;
  contentDir: string;
  sandboxQuestDir: string;
  savePath: string;
  staticDir?: string;
  checkDebounceMs?: number;
  aiHint?: AiHint;
  idleStopMs?: number;
  /** Browser origins allowed to open sockets; requests without an Origin header (local tools) are allowed. */
  allowedOrigins: string[];
}

export async function startServer(opts: ServerOptions): Promise<{ port: number; close(): Promise<void>; hub: GameHub }> {
  const quests = loadQuests(opts.contentDir, opts.sandboxQuestDir);
  const store = new SaveStore(opts.savePath);
  const hub = new GameHub({ session: new Session(quests, store.load()), store, machine: opts.machine, quests, debounceMs: opts.checkDebounceMs, aiHint: opts.aiHint, idleStopMs: opts.idleStopMs });

  const app = express();
  app.get("/api/health", (_req, res) => { res.json({ ok: true }); });
  if (opts.staticDir) app.use(express.static(opts.staticDir));

  const server = http.createServer(app);
  const sockets = {
    "/ws/game": new WebSocketServer({ noServer: true }),
    "/ws/terminal": new WebSocketServer({ noServer: true }),
  };
  sockets["/ws/game"].on("connection", (ws) => attachGameSocket(ws, hub));
  sockets["/ws/terminal"].on("connection", (ws) => attachTerminalSocket(ws, hub, opts.machine));
  server.on("upgrade", (req, socket, head) => {
    const origin = req.headers.origin;
    if (origin && !opts.allowedOrigins.includes(origin)) return socket.destroy();
    const wss = sockets[new URL(req.url ?? "", "http://x").pathname as keyof typeof sockets];
    if (!wss) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });

  await new Promise<void>((resolve) => server.listen(opts.port, opts.host, resolve));
  return {
    port: (server.address() as AddressInfo).port,
    hub,
    close: () => new Promise((resolve) => {
      hub.close();
      Object.values(sockets).forEach((wss) => wss.clients.forEach((c) => c.terminate()));
      server.close(() => resolve());
    }),
  };
}
