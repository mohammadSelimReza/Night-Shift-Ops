import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import type { Toast } from "../store/gameStore";
import "./toasts.css";

export const Toasts = ({ toasts }: { toasts: Toast[] }) => (
  <div className="toasts" aria-live="polite">
    {toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
  </div>
);
