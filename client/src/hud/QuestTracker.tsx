import type { GameView } from "../store/gameStore";

export function QuestTracker({ view }: { view: GameView }) {
  const entry = Object.entries(view.save.quests).find(([, p]) => p.status === "active" || p.status === "teaching");
  const quest = entry && view.quests.find((q) => q.id === entry[0]);
  if (!quest) return null;
  const done = view.objectives[quest.id] ?? {};
  return (
    <aside className="panel tracker">
      <p className="eyebrow">{quest.giver.name}</p>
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
