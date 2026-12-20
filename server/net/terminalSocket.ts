import type { WebSocket } from "ws";
import type { TerminalClientMsg } from "../../shared/protocol";
import type { Machine, ShellStream } from "../machine/containerManager";
import type { GameHub } from "../game/gameHub";

export function attachTerminalSocket(ws: WebSocket, hub: GameHub, machine: Machine): void {
  let shell: ShellStream | null = null;
  let size = { cols: 80, rows: 24 };
  let closed = false;

  const open = async () => {
    if (closed || !(await hub.ready())) return;
    shell = await machine.openShell(size.cols, size.rows);
    shell.onData((s) => {
      hub.history.output(s);
      if (ws.readyState === ws.OPEN) ws.send(s);
    });
    shell.onExit(async () => {
      if (closed) return;
      shell = null;
      await hub.restore(false);
    });
  };
  const reopen = () => { shell?.close(); shell = null; open(); };

  hub.on("machineReset", reopen);
  ws.on("message", (raw) => {
    let msg: TerminalClientMsg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.t === "in") { shell?.write(msg.data); hub.onTerminalInput(msg.data); }
    if (msg.t === "resize") { size = { cols: msg.cols, rows: msg.rows }; shell?.resize(msg.cols, msg.rows); }
  });
  ws.on("close", () => { closed = true; hub.off("machineReset", reopen); shell?.close(); });
  open().catch(() => {});
}
