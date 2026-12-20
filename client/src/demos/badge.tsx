import { createRoot } from "react-dom/client";
import type { Quest } from "../../../shared/quest";
import type { GameView } from "../store/gameStore";
import { PlayerBadge } from "../hud/PlayerBadge";
import { QuestTracker } from "../hud/QuestTracker";

// Demo for the PlayerBadge + QuestTracker restyle.
//   /demo-badge.html            gallery: badge at four XP values, tracker active + complete
//   /demo-badge.html?view=hud   in place, as laid out in the game HUD
//   &hud=1                      also load hud.css minus its old .tracker/.topbar rules, after ours (game cascade order)

const quest: Quest = {
  id: "town-hall",
  region: "linux-town",
  guild: "sysadmin",
  title: "New Faces in Town",
  giver: { id: "mayor", name: "Mayor Odessa" },
  building: "town-hall",
  teach: [{ speaker: "Mayor Odessa", text: "Keeper! Three engineers arrive tonight and none of them can get in." }],
  objectives: [
    { id: "groups", label: "Create group devs, and group ops with GID 2000" },
    { id: "aria-bram", label: "aria and bram: home folder, bash, in devs" },
    { id: "chen", label: "chen: UID 1500, full name Chen Wei, in ops, home folder, bash" },
    { id: "passwords", label: "Give aria, bram and chen a password" },
  ],
  hints: [
    "Start with the groups.",
    "groupadd --help and useradd --help list every flag you need.",
    "Example for a different hire: sudo useradd -m -s /bin/bash -G support dana",
    "sudo groupadd devs; sudo groupadd -g 2000 ops; then useradd for each.",
  ],
  rewards: { xp: 100 },
  revealCostXp: 20,
  clue: "One of the accounts was never approved by the town.",
};

function viewWith(status: "active" | "done", objectivesDone: string[], xp: number): GameView {
  return {
    save: { xp, quests: { [quest.id]: { status, objectivesDone, hintLevel: 0 } } },
    quests: [quest],
    objectives: { [quest.id]: Object.fromEntries(objectivesDone.map((id) => [id, true])) },
    machine: "ready",
    hintOpen: false,
    hintIndex: 0,
    aiHints: {},
    dialogue: null,
    terminalOpen: false,
    justCompleted: status === "done" ? quest.id : undefined,
    toasts: [],
  };
}

const active = viewWith("active", ["groups", "aria-bram"], 120);
const complete = viewWith("done", quest.objectives.map((o) => o.id), 220);

function Gallery() {
  return (
    <main className="gallery">
      <section className="badges">
        {[0, 120, 700, 2100].map((xp) => (
          <div key={xp} className="stage badge-stage">
            <PlayerBadge xp={xp} />
            <p className="caption">xp = {xp}</p>
          </div>
        ))}
      </section>
      <section className="trackers">
        <div className="stage tracker-stage">
          <p className="caption">active, 2 of 4 done</p>
          <QuestTracker view={active} />
        </div>
        <div className="stage tracker-stage">
          <p className="caption">complete</p>
          <QuestTracker view={complete} />
        </div>
      </section>
    </main>
  );
}

function InPlace() {
  return (
    <>
      <PlayerBadge xp={active.save.xp} />
      <div className="minimap">minimap</div>
      <QuestTracker view={active} />
    </>
  );
}

const params = new URLSearchParams(location.search);
createRoot(document.getElementById("root")!).render(params.get("view") === "hud" ? <InPlace /> : <Gallery />);

if (params.has("hud")) {
  void import("../hud/hud.css?inline").then(({ default: css }) => {
    const style = document.createElement("style");
    style.textContent = css.split("\n").filter((line) => !/^\.(tracker|topbar)\b/.test(line)).join("\n");
    document.head.append(style);
  });
}
