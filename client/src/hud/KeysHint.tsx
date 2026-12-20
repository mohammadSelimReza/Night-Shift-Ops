import { Fragment } from "react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./keys.css";

const KEYS = [
  ["E", "talk"], ["T", "terminal"], ["H", "hints"], ["Space", "jump"],
  ["C", "character"], ["Wheel", "zoom"], ["Right-drag", "rotate"],
] as const;

/** The controls legend at the bottom centre; its text reads "E talk · T terminal · … · Right-drag rotate". */
export function KeysHint({ hidden }: { hidden: boolean }) {
  if (hidden) return null;
  return (
    <p className="keys-hint">
      {KEYS.map(([key, action], i) => (
        <Fragment key={key}>
          {i > 0 && <span className="sep">{" · "}</span>}
          <span className="key"><kbd>{key}</kbd> {action}</span>
        </Fragment>
      ))}
    </p>
  );
}
