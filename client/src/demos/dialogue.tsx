import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import type { TeachBeat } from "../../../shared/quest";
import type { GameStoreApi, GameView } from "../store/gameStore";
import { DialogueBox } from "../hud/DialogueBox";
import { dialogueReducer, startDialogue, type DialogueState } from "../hud/dialogueReducer";
// Loaded after the dialogue CSS, exactly as Hud.tsx does, so leftover old rules are part of the check.
import "../hud/hud.css";

const BEATS: TeachBeat[] = [
  {
    speaker: "Mayor Odessa",
    text: "Keeper! Three engineers arrive tonight and none of them can get in.\nOn a Linux machine, every person is a user account.",
  },
  {
    speaker: "Mayor Odessa",
    text: "Every account is one line in /etc/passwd: seven fields split by colons.\nHover each field to see what it holds.",
    visual: "passwd-line",
  },
  {
    speaker: "Mayor Odessa",
    text: 'The second field only says "x". So where is the password really kept?',
    choice: {
      prompt: "Where does Linux store password hashes?",
      options: [
        { text: "/etc/shadow", correct: true, feedback: "Right. /etc/shadow is readable only by root, so hashes stay private." },
        { text: "/etc/passwd", correct: false, feedback: "Everyone can read /etc/passwd, so it only holds an x placeholder." },
        { text: "/home/<user>/.password", correct: false, feedback: "No such file. Hashes live in one root-only file." },
      ],
    },
  },
];

/** `?beat=N` opens at beat N (0-based); `&pick=M` starts with option M already chosen. */
function initialDialogue(): DialogueState {
  const q = new URLSearchParams(location.search);
  const beat = Math.min(Math.max(Number(q.get("beat") ?? 0), 0), BEATS.length - 1);
  const pick = q.get("pick");
  return { ...startDialogue("demo", BEATS), beat, picked: pick === null ? undefined : Number(pick) };
}

/** Only `dialogue`, `getState` and `subscribe` matter to DialogueBox; the rest are inert. */
function createDemoStore(): GameStoreApi {
  let view: GameView = {
    save: { xp: 0, quests: {} }, quests: [], objectives: {}, machine: "ready", dialogue: initialDialogue(),
    terminalOpen: false, toasts: [], hintOpen: false, hintIndex: 0, aiHints: {},
  };
  const listeners = new Set<(s: GameView) => void>();
  const noop = () => {};
  return {
    getState: () => view,
    closeDialogue: noop,
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    dialogue(action) {
      if (!view.dialogue) return;
      const next = dialogueReducer(view.dialogue, action);
      view = { ...view, dialogue: next.done ? startDialogue("demo", BEATS) : next };
      listeners.forEach((cb) => cb(view));
    },
    talkTo: noop, requestHint: noop, toggleHints: noop, cycleHint: noop, setTerminalOpen: noop, restoreMachine: noop,
  };
}

function Demo({ store }: { store: GameStoreApi }) {
  const view = useSyncExternalStore(store.subscribe, store.getState);
  return <div className="hud">{view.dialogue && <DialogueBox store={store} d={view.dialogue} />}</div>;
}

createRoot(document.getElementById("hud")!).render(<Demo store={createDemoStore()} />);
