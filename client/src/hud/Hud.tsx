import { useEffect, useState } from "react";
import { useGameStore, type GameStoreApi } from "../store/gameStore";
import { loadQuality, saveQuality, type Quality } from "../world/quality";
import type { MinimapSource } from "./minimapSource";
import { Copyright } from "./Copyright";
import { DialogueBox } from "./DialogueBox";
import { HintPanel } from "./HintPanel";
import { Journal } from "./Journal";
import { KeysHint } from "./KeysHint";
import { LoadingScreen } from "./LoadingScreen";
import { MachineBanner } from "./MachineBanner";
import { Minimap } from "./Minimap";
import { PlayerBadge } from "./PlayerBadge";
import { QuestTracker } from "./QuestTracker";
import { SettingsButton, SettingsModal } from "./Settings";
import { TerminalPanel } from "./TerminalPanel";
import { Toasts } from "./Toasts";
import "./fonts.css";
import "./hud.css";

const VOLUME_KEY = "dq.volume";
const typingInTerminal = () => document.activeElement?.closest(".term-panel") != null;
const readVolume = () => { try { return Number(localStorage.getItem(VOLUME_KEY) ?? 0.7); } catch { return 0.7; } };

export interface HudProps { store: GameStoreApi; minimap: MinimapSource | null; loading: { progress: number; done: boolean } }

export function Hud({ store, minimap, loading }: HudProps) {
  const view = useGameStore(store);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [quality, setQuality] = useState<Quality>(loadQuality);
  const [volume, setVolume] = useState(readVolume);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = store.getState();
      if (e.key === "Escape" && s.dialogue) { store.closeDialogue(); return; }
      if (e.key === "Escape" && journalOpen) { setJournalOpen(false); return; }
      if (e.key === "Escape" && (e.shiftKey || !typingInTerminal())) store.setTerminalOpen(false);
      if (typingInTerminal() || s.dialogue || settingsOpen) return;
      if (e.key.toLowerCase() === "t") { e.preventDefault(); store.setTerminalOpen(!s.terminalOpen); }
      if (e.key.toLowerCase() === "h") store.toggleHints();
      if (e.key.toLowerCase() === "j") setJournalOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [store, settingsOpen, journalOpen]);

  const changeQuality = (q: Quality) => {
    setQuality(q);
    saveQuality(q);
    location.reload();
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    try { localStorage.setItem(VOLUME_KEY, String(v)); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent("dq-volume", { detail: v }));
  };

  return (
    <div className="hud">
      <PlayerBadge xp={view.save.xp} />
      <SettingsButton onClick={() => setSettingsOpen(true)} />
      {minimap && <Minimap source={minimap} />}
      <MachineBanner view={view} store={store} />
      <QuestTracker view={view} />
      <HintPanel view={view} store={store} />
      {view.dialogue && <DialogueBox store={store} d={view.dialogue} />}
      <TerminalPanel open={view.terminalOpen && !view.dialogue} onClose={() => store.setTerminalOpen(false)} />
      <Toasts toasts={view.toasts} />
      <KeysHint hidden={view.dialogue !== null || view.terminalOpen} />
      <Copyright />
      <Journal view={view} open={journalOpen} onClose={() => setJournalOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} quality={quality} onQuality={changeQuality} volume={volume} onVolume={changeVolume} />
      <LoadingScreen progress={loading.progress} done={loading.done} />
    </div>
  );
}
