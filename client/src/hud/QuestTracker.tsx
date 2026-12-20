import type { GameView } from "../store/gameStore";
import "./fonts.css";
import "./tracker.css";

export function QuestTracker({ view }: { view: GameView }) {
  const current = Object.entries(view.save.quests).find(([, p]) => p.status === "active" || p.status === "teaching")?.[0];
  const quest = view.quests.find((q) => q.id === (current ?? view.justCompleted));
  if (!quest) return null;
  const complete = view.save.quests[quest.id]?.status === "done";
  const done = view.objectives[quest.id] ?? {};
  return (
    <aside className={complete ? "panel tracker complete" : "panel tracker"}>
      <p className="eyebrow">{complete ? "Quest complete ✔" : quest.giver.name}</p>
      <h3>{quest.title}</h3>
      <ul>
        {quest.objectives.map((o) => (
          <li key={o.id} className={done[o.id] ? "done" : ""}>
            <span className="mark">{done[o.id] ? "✔" : "○"}</span>{o.label}
          </li>
        ))}
      </ul>
    </aside>
  );
}
