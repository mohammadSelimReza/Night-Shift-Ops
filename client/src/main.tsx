import { createRoot } from "react-dom/client";
import { createGameClient } from "./net/gameClient";
import { createGameStore } from "./store/gameStore";
import { Hud } from "./hud/Hud";

const store = createGameStore(createGameClient());

createRoot(document.getElementById("hud")!).render(
  <>
    <Hud store={store} />
    <button style={{ position: "fixed", left: 16, top: 52 }} onClick={() => store.talkTo("mayor")}>Talk to Mayor (debug)</button>
  </>,
);
