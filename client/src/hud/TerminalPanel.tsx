import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { reconnectingSocket } from "../net/socket";
import "./fonts.css";
import "./terminal.css";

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
    // A hidden terminal must not keep the keyboard, or game keys stop working.
    if (!open && host.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }, [open]);

  useEffect(() => () => dispose.current?.(), []);

  return (
    <section className={`term-panel ${open ? "" : "hidden"}`} data-testid="terminal">
      <header className="term-bar">
        <LanternIcon />
        <span className="term-title">player@linux-town</span>
        <button className="term-close" onClick={onClose} title="Close terminal (Shift+Esc)" aria-label="Close terminal">✕</button>
      </header>
      <div ref={host} className="term-host" />
    </section>
  );
}

const LanternIcon = () => (
  <svg className="term-lantern" viewBox="0 0 16 22" aria-hidden="true">
    <path d="M6 3.2a2 2 0 1 1 4 0" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M3.5 7.5h9L10.5 4.8h-5z" fill="currentColor" />
    <rect x="4" y="7.5" width="8" height="9" rx="1" fill="#3a2410" stroke="currentColor" strokeWidth="1" />
    <ellipse cx="8" cy="12" rx="2.1" ry="2.8" fill="#ffb35c" />
    <path d="M3 16.5h10l-1.4 2.4H4.4z" fill="currentColor" />
  </svg>
);
