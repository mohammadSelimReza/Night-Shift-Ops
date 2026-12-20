import type { Toast } from "../store/gameStore";
import "./fonts.css";
import "./toasts.css";

export const Toasts = ({ toasts }: { toasts: Toast[] }) => (
  <div className="toasts" aria-live="polite">
    {toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
  </div>
);
