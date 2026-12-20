import type { GameView } from "../store/gameStore";
import { rankFor } from "./rank";
import { journal } from "./journal";
import "./fonts.css";
import "./journal.css";

const STATUS: Record<string, string> = { locked: "Not yet offered", available: "Waiting for you", teaching: "In lesson", active: "In progress", done: "Complete" };

export function Journal({ view, open, onClose }: { view: GameView; open: boolean; onClose(): void }) {
  if (!open) return null;
  const rank = rankFor(view.save.xp);
  return (
    <div className="journal-backdrop" onClick={onClose}>
      <section className="journal" role="dialog" aria-label="Journal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Journal</h2>
          <p className="journal-rank">{rank.name} · {view.save.xp} XP</p>
          <button className="journal-close" onClick={onClose} aria-label="Close journal (Esc)">✕</button>
        </header>
        <div className="journal-guilds">
          {journal(view.quests, view.save).map((g) => (
            <article key={g.id} className={`journal-guild ${g.locked ? "locked" : ""}`} style={{ ["--guild" as string]: g.colour }}>
              <div className="journal-guild-head">
                <h3>{g.name}</h3>
                <span>{g.locked ?? `${g.done}/${g.total} quests`}</span>
              </div>
              <p className="journal-topics">{g.topics}</p>
              {!g.locked && (
                <div className="journal-bar" aria-hidden><span style={{ width: `${g.total ? (100 * g.done) / g.total : 0}%` }} /></div>
              )}
              {g.quests.map((q) => (
                <div key={q.id} className={`journal-quest ${q.status}`}>
                  <span className="journal-quest-title">{q.title}</span>
                  <span className="journal-quest-state">{STATUS[q.status]} · {q.objectivesDone}/{q.objectives}</span>
                </div>
              ))}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
