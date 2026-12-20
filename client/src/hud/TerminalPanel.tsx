import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { reconnectingSocket } from "../net/socket";

const THEME = { background: "#0b0f17", foreground: "#d7dce5", cursor: "#f2c14e", yellow: "#f2c14e", brightBlack: "#6b7280" };

/** The terminal is created the first time it is shown (it can't measure itself while hidden) and lives until unmount. */
function createTerminal(host: HTMLElement): () => void {
  const term = new Terminal({ fontSize: 18, fontFamily: 'Consolas, "DejaVu Sans Mono", monospace', theme: THEME, cursorBlink: true });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(host);
  const socket = reconnectingSocket("/ws/terminal", { onMessage: (d) => term.write(d) });
  term.onData((data) => socket.send(JSON.stringify({ t: "in", data })));
  term.onResize(({ cols, rows }) => socket.send(JSON.stringify({ t: "resize", cols, rows })));
  const observer = new ResizeObserver(() => {
    if (host.offsetParent) { fit.fit(); term.focus(); }
  });
  observer.observe(host);
  return () => { observer.disconnect(); term.dispose(); };
}

export function TerminalPanel({ open, onClose }: { open: boolean; onClose(): void }) {
  const host = useRef<HTMLDivElement>(null);
  const dispose = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (open && !dispose.current) dispose.current = createTerminal(host.current!);
  }, [open]);

  useEffect(() => () => dispose.current?.(), []);

  return (
    <section className={`panel term-panel ${open ? "" : "hidden"}`} data-testid="terminal">
      <header>
        <span>player@linux-town</span>
        <button onClick={onClose} title="Close terminal (Shift+Esc)">✕</button>
      </header>
      <div ref={host} className="term-host" />
    </section>
  );
}
