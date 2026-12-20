import type { ReactNode } from "react";
import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import type { GameStoreApi, GameView } from "../store/gameStore";
import { hintHistory } from "./hints";
import "./hint.css";

const MAX_LEVEL = 4;

/** Pip's hint panel: H toggles it, ◀ ▶ cycle unlocked hints, the button asks for the next one. */
export function HintPanel({ view, store }: { view: GameView; store: GameStoreApi }) {
  if (!view.hintOpen) return null;
  const questId = Object.keys(view.save.quests).find((id) => view.save.quests[id].status === "active");
  const quest = view.quests.find((q) => q.id === questId);
  if (!quest || !questId) {
    return (
      <aside className="pip-hint">
        <PipHeader subtitle="Lantern spirit" onClose={store.toggleHints} />
        <p>Nothing to hint at yet. Find someone with a glowing marker!</p>
      </aside>
    );
  }
  const level = view.save.quests[questId].hintLevel;
  const history = hintHistory(quest.hints, level, view.aiHints[questId] ?? {});
  const index = Math.min(view.hintIndex, Math.max(history.length - 1, 0));
  const nextIsReveal = level === MAX_LEVEL - 1;
  const fromAi = Boolean(view.aiHints[questId]?.[index + 1]);
  const subtitle = (
    <>
      Hint {history.length ? index + 1 : 0} of {MAX_LEVEL}
      {fromAi && <span className="ai" title="Pip wrote this one just for you">✦</span>}
    </>
  );

  return (
    <aside className="pip-hint">
      <PipHeader subtitle={subtitle} onClose={store.toggleHints}>
        {history.length > 1 && (
          <span className="cycle">
            <button onClick={() => store.cycleHint(-1)} aria-label="Previous hint">◀</button>
            <button onClick={() => store.cycleHint(1)} aria-label="Next unlocked hint">▶</button>
          </span>
        )}
      </PipHeader>
      <p>{history.length ? history[index] : "Stuck? I can nudge you in the right direction."}</p>
      {level < MAX_LEVEL && (
        <button className={nextIsReveal ? "more reveal" : "more"} onClick={store.requestHint}>
          {history.length === 0 ? "Give me a nudge" : nextIsReveal ? `Reveal the answer (−${quest.revealCostXp} XP)` : "Next hint"}
        </button>
      )}
    </aside>
  );
}

function PipHeader({ subtitle, onClose, children }: { subtitle: ReactNode; onClose(): void; children?: ReactNode }) {
  return (
    <header>
      <PipLantern />
      <span className="pip-name">
        <b>Pip</b>
        <small>{subtitle}</small>
      </span>
      {children}
      <button className="close" onClick={onClose} aria-label="Hide hints">✕</button>
    </header>
  );
}

/** Pip's emblem: a little wisp with eyes inside an iron lantern, on a gold-rimmed medallion. */
function PipLantern() {
  return (
    <svg className="pip-lantern" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id="pip-glow">
          <stop offset="0" stopColor="#9ab8ff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#9ab8ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pip-wisp" cx="0.45" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#eef3ff" />
          <stop offset="0.5" stopColor="#b4c9ff" />
          <stop offset="1" stopColor="#7393e0" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="23" fill="#15110c" stroke="#e8b85a" strokeOpacity="0.6" />
      <circle cx="24" cy="24" r="20.5" fill="none" stroke="#3a3f47" strokeWidth="2" />
      <circle cx="24" cy="25" r="17" fill="url(#pip-glow)" />
      <path d="M21 12.5a3 3 0 1 1 6 0" fill="none" stroke="#9aa2ad" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M17 17h14l-3-4h-8z" fill="#6b727d" />
      <rect x="17.5" y="17" width="13" height="14.5" rx="2" fill="#1b2741" stroke="#9aa2ad" strokeWidth="1.3" />
      <circle cx="24" cy="24.2" r="5" fill="url(#pip-wisp)" />
      <ellipse cx="22.3" cy="23.8" rx="0.75" ry="0.95" fill="#1b2741" />
      <ellipse cx="25.7" cy="23.8" rx="0.75" ry="0.95" fill="#1b2741" />
      <path d="M16.5 31.5h15l-2 3h-11z" fill="#6b727d" />
    </svg>
  );
}
