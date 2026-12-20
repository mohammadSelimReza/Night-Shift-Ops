import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import type { GameStoreApi, GameView } from "../store/gameStore";
import "./banner.css";

export function MachineBanner({ view, store }: { view: GameView; store: GameStoreApi }) {
  if (view.machine === "ready") return null;
  const restarting = view.machine === "restarting";
  return (
    <div className={`banner ${view.machine}`} role="status">
      {restarting ? <Hourglass /> : <Warning />}
      <span className="banner-text">{restarting ? "Your machine is restarting…" : view.machineMessage}</span>
      {view.machine === "error" && <button onClick={store.restoreMachine}>Restore machine</button>}
    </div>
  );
}

const Hourglass = () => (
  <svg className="banner-sigil" viewBox="0 0 20 24" aria-hidden="true">
    <path d="M4 3h12M4 21h12M6 3c0 5 8 5 8 9s-8 4-8 9M14 3c0 5-8 5-8 9s8 4 8 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M7.5 19.5h5L10 16.5z" fill="currentColor" />
  </svg>
);

const Warning = () => (
  <svg className="banner-sigil" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3 22 20H2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M12 9.5v5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="12" cy="17.2" r="1.1" fill="currentColor" />
  </svg>
);
