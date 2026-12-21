import { useEffect } from "react";
import type { GameStoreApi } from "../store/gameStore";
import type { DialogueState } from "./dialogueReducer";
import { isAnsweredCorrectly } from "./dialogueReducer";
import { Portrait } from "./Portrait";
import { portraitId } from "./portrait";
import { TeachVisual } from "./visuals";
import "./fonts.css";
import "./dialogue.css";

export function DialogueBox({ store, d }: { store: GameStoreApi; d: DialogueState }) {
  const beat = d.beats[d.beat];
  const choice = beat.choice;
  const picked = d.picked !== undefined ? choice?.options[d.picked] : undefined;
  const canContinue = isAnsweredCorrectly(d);

  useEffect(() => {
    const focused = document.activeElement as HTMLElement | null;
    if (focused && !focused.closest(".panel.dialogue")) focused.blur();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((key === "enter" || key === " ") && canContinue) {
        e.preventDefault();
        store.dialogue({ type: "next" });
        return;
      }
      const options = [...document.querySelectorAll<HTMLButtonElement>(".panel.dialogue .option:not(:disabled)")];
      if (!options.length) return;
      const step = key === "arrowdown" || key === "s" ? 1 : key === "arrowup" || key === "w" ? -1 : 0;
      if (step) {
        e.preventDefault();
        const i = options.indexOf(document.activeElement as HTMLButtonElement);
        options[(i + step + options.length) % options.length].focus();
      } else if (key === "enter" && !options.includes(document.activeElement as HTMLButtonElement)) {
        e.preventDefault();
        options[0].focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, canContinue]);

  return (
    <section className="panel dialogue" aria-live="polite">
      <button className="dialogue-close" onClick={() => store.closeDialogue()} aria-label="Close conversation (Esc)" title="Close (Esc)">✕</button>
      <FrameCorners />
      <div className="dlg-medallion">
        <Portrait id={portraitId(beat.speaker)} name={beat.speaker} size={96} />
      </div>
      <div className="dialogue-body">
        <h3 className="dlg-name">{beat.speaker}</h3>
        <p className="line" key={d.beat}>{beat.text}</p>
        <TeachVisual visual={beat.visual} />
        {choice && (
          <div className="choice">
            <p className="prompt">{choice.prompt}</p>
            {choice.options.map((o, i) => (
              <button key={i} className={d.picked === i ? `option ${o.correct ? "right" : "wrong"}` : "option"}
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
          {canContinue && <kbd className="dlg-key" aria-hidden="true">Enter</kbd>}
          <span className="progress">
            <span className="dlg-pips" aria-hidden="true">
              {d.beats.map((_, i) => <i key={i} className={i < d.beat ? "done" : i === d.beat ? "on" : undefined} />)}
            </span>
            {d.beat + 1}/{d.beats.length}
          </span>
        </div>
      </div>
    </section>
  );
}

const CORNERS = ["tl", "tr", "bl", "br"] as const;

/** One iron corner cap with a gold edge; CSS mirrors it into each corner. */
function FrameCorners() {
  return (
    <>
      {CORNERS.map((c) => (
        <svg key={c} className={`dlg-corner ${c}`} viewBox="0 0 34 34" aria-hidden="true" focusable="false">
          <path className="cap" d="M1.5 1.5H30L25 6.5H10A3.5 3.5 0 0 0 6.5 10V25L1.5 30Z" />
          <path className="leaf" d="M12 9.5L14.5 12 12 14.5 9.5 12Z" />
          <circle className="rivet" cx="4" cy="4" r="1.7" />
        </svg>
      ))}
    </>
  );
}
