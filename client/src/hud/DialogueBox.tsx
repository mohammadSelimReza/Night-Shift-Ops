import { useEffect } from "react";
import type { GameStoreApi } from "../store/gameStore";
import type { DialogueState } from "./dialogueReducer";
import { isAnsweredCorrectly } from "./dialogueReducer";
import { TeachVisual } from "./visuals";

export function DialogueBox({ store, d }: { store: GameStoreApi; d: DialogueState }) {
  const beat = d.beats[d.beat];
  const choice = beat.choice;
  const picked = d.picked !== undefined ? choice?.options[d.picked] : undefined;
  const canContinue = isAnsweredCorrectly(d);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && canContinue) { e.preventDefault(); store.dialogue({ type: "next" }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, canContinue]);

  return (
    <section className="panel dialogue" aria-live="polite">
      <div className="portrait">{beat.speaker[0]}</div>
      <div className="dialogue-body">
        <h3>{beat.speaker}</h3>
        <p className="line">{beat.text}</p>
        <TeachVisual visual={beat.visual} />
        {choice && (
          <div className="choice">
            <p className="prompt">{choice.prompt}</p>
            {choice.options.map((o, i) => (
              <button key={i} className={`option ${d.picked === i ? (o.correct ? "right" : "wrong") : ""}`}
                disabled={d.picked !== undefined} onClick={() => store.dialogue({ type: "pick", index: i })}>
                {o.text}
              </button>
            ))}
            {picked && <p className={picked.correct ? "feedback right" : "feedback wrong"}>{picked.feedback}</p>}
          </div>
        )}
        <div className="actions">
          {picked && !picked.correct && <button onClick={() => store.dialogue({ type: "retry" })}>Try again</button>}
          {canContinue && (
            <button className="primary" onClick={() => store.dialogue({ type: "next" })}>
              {d.beat === d.beats.length - 1 ? "I'm ready" : "Continue ▸"}
            </button>
          )}
          <span className="progress">{d.beat + 1}/{d.beats.length}</span>
        </div>
      </div>
    </section>
  );
}
