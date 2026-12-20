import type { WebSocket } from "ws";
import type { ClientMsg, ServerMsg } from "../../shared/protocol";
import type { GameHub } from "../game/gameHub";

export function attachGameSocket(ws: WebSocket, hub: GameHub): void {
  const send = (m: ServerMsg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));
  const remove = hub.addClient(send);
  ws.on("message", (raw) => {
    let msg: ClientMsg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    hub.handle(msg, send).catch(() => send({ t: "machine", state: "error", message: "Something went wrong. Use 'Restore machine'." }));
  });
  ws.on("close", remove);
}
