import type { GameStoreApi, GameView } from "../store/gameStore";

export function MachineBanner({ view, store }: { view: GameView; store: GameStoreApi }) {
  if (view.machine === "ready") return null;
  return (
    <div className={`banner ${view.machine}`} role="status">
      {view.machine === "restarting" ? "Your machine is restarting…" : view.machineMessage}
      {view.machine === "error" && <button onClick={store.restoreMachine}>Restore machine</button>}
    </div>
  );
}
