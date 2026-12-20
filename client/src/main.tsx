import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createGameClient } from "./net/gameClient";
import { createGameStore } from "./store/gameStore";
import { createWorld, type World } from "./world/World";
import { trackLoading } from "./world/loadingProgress";
import { Hud } from "./hud/Hud";

const store = createGameStore(createGameClient());
const tracker = trackLoading();
const world = createWorld(document.getElementById("world") as HTMLCanvasElement, store);

function App() {
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState<World | null>(null);
  useEffect(() => tracker.subscribe((p) => setProgress(p.ratio)), []);
  useEffect(() => { world.then(setReady); }, []);
  return <Hud store={store} minimap={ready?.minimap ?? null} loading={{ progress: ready ? 1 : progress, done: ready !== null }} />;
}

createRoot(document.getElementById("hud")!).render(<App />);
requestAnimationFrame(() => document.getElementById("boot")?.remove());
