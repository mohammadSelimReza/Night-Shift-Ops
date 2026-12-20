import type { WebSocket } from "ws";
import type { TerminalClientMsg } from "../../shared/protocol";
import type { Machine, ShellStream } from "../machine/containerManager";
import type { GameHub } from "../game/gameHub";

/** A shell that dies this soon after opening is broken (e.g. the player's login shell was removed): rebuild. */
const INSTANT_EXIT_MS = 2000;

export function attachTerminalSocket(ws: WebSocket, hub: GameHub, machine: Machine): void {
  let shell: ShellStream | null = null;
  let size = { cols: 80, rows: 24 };
  let closed = false;

  const open = async () => {
    if (closed || !(await hub.ready())) return;
    const current = await machine.openShell(size.cols, size.rows);
    const openedAt = Date.now();
    shell = current;
    current.onData((s) => {
      hub.history.output(s);
      if (ws.readyState === ws.OPEN) ws.send(s);
    });
    current.onExit(() => {
      if (closed || shell !== current) return;
      shell = null;
      hub.restore(Date.now() - openedAt < INSTANT_EXIT_MS);
    });
  };
  const reopen = () => {
    const old = shell;
    shell = null;
    old?.close();
    open().catch((err) => hub.reportMachineError(err));
  };

  hub.on("machineReset", reopen);
  ws.on("message", (raw) => {
    let msg: TerminalClientMsg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.t === "in") { shell?.write(msg.data); hub.onTerminalInput(msg.data); }
    if (msg.t === "resize") { size = { cols: msg.cols, rows: msg.rows }; shell?.resize(msg.cols, msg.rows).catch(() => {}); }
  });
  ws.on("close", () => { closed = true; hub.off("machineReset", reopen); shell?.close(); });
  open().catch((err) => hub.reportMachineError(err));
}
