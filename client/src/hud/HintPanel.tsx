import type { GameStoreApi, GameView } from "../store/gameStore";
import { hintHistory } from "./hints";

const MAX_LEVEL = 4;

/** Pip's hint panel: H toggles it, ◀ ▶ cycle unlocked hints, the button asks for the next one. */
export function HintPanel({ view, store }: { view: GameView; store: GameStoreApi }) {
  if (!view.hintOpen) return null;
  const questId = Object.keys(view.save.quests).find((id) => view.save.quests[id].status === "active");
  const quest = view.quests.find((q) => q.id === questId);
  if (!quest || !questId) {
    return (
      <aside className="pip-hint">
        <b>Pip</b>
        <p>Nothing to hint at yet. Find someone with a glowing marker!</p>
      </aside>
    );
  }
  const level = view.save.quests[questId].hintLevel;
  const history = hintHistory(quest.hints, level, view.aiHints[questId] ?? {});
  const index = Math.min(view.hintIndex, Math.max(history.length - 1, 0));
  const nextIsReveal = level === MAX_LEVEL - 1;

  return (
    <aside className="pip-hint">
      <header>
        <b>Pip · hint {history.length ? index + 1 : 0}/{MAX_LEVEL}{view.aiHints[questId]?.[index + 1] ? " ✦" : ""}</b>
        {history.length > 1 && (
          <span className="cycle">
            <button onClick={() => store.cycleHint(-1)} aria-label="Previous hint">◀</button>
            <button onClick={() => store.cycleHint(1)} aria-label="Next unlocked hint">▶</button>
          </span>
        )}
        <button className="close" onClick={store.toggleHints} aria-label="Hide hints">✕</button>
      </header>
      <p>{history.length ? history[index] : "Stuck? I can nudge you in the right direction."}</p>
      {level < MAX_LEVEL && (
        <button className="more" onClick={store.requestHint}>
          {history.length === 0 ? "Give me a nudge" : nextIsReveal ? `Reveal the answer (−${quest.revealCostXp} XP)` : "Next hint"}
        </button>
      )}
    </aside>
  );
}
