import type { Toast } from "../store/gameStore";

export const Toasts = ({ toasts }: { toasts: Toast[] }) => (
  <div className="toasts">
    {toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
  </div>
);
