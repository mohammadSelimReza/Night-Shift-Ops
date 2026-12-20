import { useState } from "react";
import "./visuals.css";

export interface Field { value: string; label: string; detail: string }

/** A colon-separated config line whose fields explain themselves on hover/focus. */
export function FieldLine({ fields }: { fields: Field[] }) {
  const [active, setActive] = useState(0);
  return (
    <div className="field-line">
      <div className="field-frame">
        <code className="field-code">
          {fields.map((f, i) => (
            <span key={i}>
              {i > 0 && <span className="sep">:</span>}
              <button
                className={i === active ? "field on" : "field"}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
              >
                {f.value || "∅"}
              </button>
            </span>
          ))}
        </code>
      </div>
      <p className="field-explain"><b>{fields[active].label}</b> — {fields[active].detail}</p>
    </div>
  );
}
