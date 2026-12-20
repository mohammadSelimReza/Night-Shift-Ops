import { createRoot } from "react-dom/client";
import { createGameClient } from "./net/gameClient";
import { createGameStore } from "./store/gameStore";
import { createWorld } from "./world/World";
import { Hud } from "./hud/Hud";

const store = createGameStore(createGameClient());
createRoot(document.getElementById("hud")!).render(<Hud store={store} />);
createWorld(document.getElementById("world") as HTMLCanvasElement, store);
