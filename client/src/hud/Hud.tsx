import { useEffect } from "react";
import { useGameStore, type GameStoreApi } from "../store/gameStore";
import { DialogueBox } from "./DialogueBox";
import { QuestTracker } from "./QuestTracker";
import { TerminalPanel } from "./TerminalPanel";
import { Toasts } from "./Toasts";
import { MachineBanner } from "./MachineBanner";
import "./hud.css";

const typingInTerminal = () => document.activeElement?.closest(".term-panel") != null;

export function Hud({ store }: { store: GameStoreApi }) {
  const view = useGameStore(store);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = store.getState();
      if (e.key === "Escape" && (e.shiftKey || !typingInTerminal())) store.setTerminalOpen(false);
      if (typingInTerminal() || s.dialogue) return;
      if (e.key.toLowerCase() === "t") { e.preventDefault(); store.setTerminalOpen(!s.terminalOpen); }
      if (e.key.toLowerCase() === "h") store.requestHint();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [store]);

  return (
    <div className="hud">
      <header className="topbar">
        <span className="xp">XP {view.save.xp}</span>
        <span className="keys">T terminal · H hint · E talk</span>
      </header>
      <MachineBanner view={view} store={store} />
      <QuestTracker view={view} />
      {view.lastHint && (
        <div className="pip-hint">
          <b>Pip · hint {view.lastHint.level}/4{view.lastHint.source === "ai" ? " ✦" : ""}</b>
          <p>{view.lastHint.text}</p>
        </div>
      )}
      {view.dialogue && <DialogueBox store={store} d={view.dialogue} />}
      <TerminalPanel open={view.terminalOpen && !view.dialogue} onClose={() => store.setTerminalOpen(false)} />
      <Toasts toasts={view.toasts} />
      <footer className="copyright">© 2026 Selim Reza · All rights reserved</footer>
    </div>
  );
}
