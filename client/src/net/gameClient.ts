import type { ClientMsg, ServerMsg } from "../../../shared/protocol";
import { reconnectingSocket } from "./socket";

export interface GameClient {
  send(m: ClientMsg): void;
  subscribe(cb: (m: ServerMsg) => void): () => void;
}

export function createGameClient(path = "/ws/game"): GameClient {
  const listeners = new Set<(m: ServerMsg) => void>();
  const socket = reconnectingSocket(path, {
    onOpen: () => socket.send(JSON.stringify({ t: "hello" } satisfies ClientMsg)),
    onMessage: (data) => listeners.forEach((cb) => cb(JSON.parse(data))),
  });
  return {
    send: (m) => socket.send(JSON.stringify(m)),
    subscribe: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
  };
}
