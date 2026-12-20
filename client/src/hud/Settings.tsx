import { useEffect, useId, useRef, type CSSProperties, type SyntheticEvent } from "react";
import type { Quality } from "../world/quality";
import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./settings.css";

const QUALITY_OPTIONS: readonly { value: Quality; label: string; note: string }[] = [
  { value: "low", label: "Low", note: "Fastest: no shadows or glow." },
  { value: "medium", label: "Medium", note: "Balanced: shadows and lantern glow." },
  { value: "high", label: "High", note: "Best looks: soft shadows, glow and ambient light." },
];

/** Key reference shown in the modal; keep it in step with the game's key handlers. */
export const CONTROLS: readonly (readonly [keys: readonly string[], action: string])[] = [
  [["Click"], "Walk to a spot"],
  [["W", "A", "S", "D"], "Walk (arrows work too)"],
  [["Right-drag"], "Turn the camera"],
  [["Wheel"], "Zoom"],
  [["E"], "Talk"],
  [["T"], "Open the terminal"],
  [["H"], "Pip's hints"],
  [["Space"], "Jump"],
  [["C"], "Change character"],
  [["Esc"], "Close a panel"],
];

const GEAR =
  "M10.09 4.03L10.18 1.56L13.82 1.56L13.91 4.03L16.28 5.01L18.1 3.33L20.67 5.9L18.99 7.72L19.97 10.09L22.44 10.18" +
  "L22.44 13.82L19.97 13.91L18.99 16.28L20.67 18.1L18.1 20.67L16.28 18.99L13.91 19.97L13.82 22.44L10.18 22.44L10.09 19.97" +
  "L7.72 18.99L5.9 20.67L3.33 18.1L5.01 16.28L4.03 13.91L1.56 13.82L1.56 10.18L4.03 10.09L5.01 7.72L3.33 5.9L5.9 3.33" +
  "L7.72 5.01ZM15.6 12a3.6 3.6 0 1 0 -7.2 0a3.6 3.6 0 1 0 7.2 0Z";

/** Gear medallion that sits right of the player badge (top-left). */
export function SettingsButton({ onClick }: { onClick(): void }) {
  return (
    <button type="button" className="settings-gear" onClick={onClick} aria-label="Settings" aria-haspopup="dialog" title="Settings">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d={GEAR} /></svg>
    </button>
  );
}

export interface SettingsModalProps {
  open: boolean;
  onClose(): void;
  quality: Quality;
  onQuality(q: Quality): void;
  volume: number;
  onVolume(v: number): void;
}

/** RPG-framed settings window. Esc closes it; focus moves in on open and back to the opener on close. Persists nothing. */
export function SettingsModal(props: SettingsModalProps) {
  return props.open ? <SettingsDialog {...props} /> : null;
}

function SettingsDialog({ onClose, quality, onQuality, volume, onVolume }: SettingsModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const percent = Math.round(volume * 100);
  const note = QUALITY_OPTIONS.find((o) => o.value === quality)?.note;

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("input:checked")?.focus();
    return () => {
      dialog.close();
      opener?.focus();
    };
  }, []);

  const onCancel = (e: SyntheticEvent) => {
    e.preventDefault();
    onClose();
  };
  // Chrome may skip the cancel event and close the dialog itself (e.g. Esc pressed twice); keep `open` in step.
  const onClosed = (e: SyntheticEvent<HTMLDialogElement>) => {
    if (!e.currentTarget.open) onClose();
  };

  return (
    <dialog ref={ref} className="settings-dialog" aria-labelledby={`${id}title`}
      onCancel={onCancel} onClose={onClosed} onKeyDown={(e) => e.stopPropagation()}>
      <div className="settings-panel">
        {["tl", "tr", "bl", "br"].map((corner) => <span key={corner} className={`settings-corner ${corner}`} aria-hidden="true" />)}
        <header className="settings-head">
          <h2 id={`${id}title`} className="settings-title">Settings</h2>
          <div className="settings-rule" aria-hidden="true"><span /></div>
        </header>
        <div className="settings-body">
          <div className="settings-column">
            <fieldset className="settings-field">
              <legend className="settings-label">Graphics quality</legend>
              <div className="settings-segments">
                {QUALITY_OPTIONS.map((o) => (
                  <label key={o.value} className="settings-segment">
                    <input type="radio" name={`${id}quality`} value={o.value}
                      checked={o.value === quality} onChange={() => onQuality(o.value)} />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
              <p className="settings-note">{note}</p>
            </fieldset>
            <div className="settings-field">
              <div className="settings-row">
                <label className="settings-label" htmlFor={`${id}volume`}>Master volume</label>
                <output className="settings-value" htmlFor={`${id}volume`}>{percent}%</output>
              </div>
              <input id={`${id}volume`} className="settings-range" type="range" min={0} max={1} step={0.05}
                value={volume} aria-valuetext={`${percent}%`} onChange={(e) => onVolume(Number(e.currentTarget.value))}
                style={{ "--fill": `${percent}%` } as CSSProperties} />
            </div>
          </div>
          <section className="settings-column settings-keys" aria-labelledby={`${id}controls`}>
            <h3 id={`${id}controls`} className="settings-label">Controls</h3>
            <dl className="settings-controls">
              {CONTROLS.map(([keys, action]) => (
                <div key={action}>
                  <dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        <footer className="settings-foot">
          <span className="settings-hint"><kbd>Esc</kbd> also closes this window</span>
          <button type="button" className="settings-close" onClick={onClose}>Close</button>
        </footer>
      </div>
    </dialog>
  );
}
