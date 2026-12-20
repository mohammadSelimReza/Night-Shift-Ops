import { useState, type CSSProperties } from "react";
import "@fontsource/cinzel/600.css";
import { monogram, portraitUrl } from "./portrait";

type ImageStatus = "loading" | "loaded" | "failed";

/**
 * Gold-ringed medallion showing /assets/portraits/<id>.png, or a Cinzel monogram when that file is missing.
 * Styles are inline (scaled from `size`) so the medallion looks the same wherever it is mounted.
 */
export function Portrait({ id, name, size }: { id: string; name: string; size: number }) {
  const [image, setImage] = useState<{ id: string; status: ImageStatus }>({ id, status: "loading" });
  const status = image.id === id ? image.status : "loading";
  const s = medallionStyles(size);

  return (
    <span className="portrait-medallion" role="img" aria-label={name} style={s.medallion}>
      <span className="portrait-monogram" aria-hidden="true" style={s.monogram}>{monogram(name)}</span>
      {status !== "failed" && (
        <img
          key={id}
          src={portraitUrl(id)}
          alt=""
          draggable={false}
          style={{ ...s.image, opacity: status === "loaded" ? 1 : 0 }}
          onLoad={() => setImage({ id, status: "loaded" })}
          onError={() => setImage({ id, status: "failed" })}
        />
      )}
      <span aria-hidden="true" style={s.shade} />
    </span>
  );
}

const GOLD = "var(--gold, #e8b85a)";

function medallionStyles(size: number): Record<"medallion" | "monogram" | "image" | "shade", CSSProperties> {
  const ring = Math.max(2, Math.round(size / 32));
  const px = (f: number) => `${Math.round(size * f)}px`;
  const fill: CSSProperties = { position: "absolute", inset: 0, borderRadius: "50%" };
  return {
    medallion: {
      position: "relative",
      display: "inline-grid",
      placeItems: "center",
      flex: "none",
      boxSizing: "border-box",
      width: size,
      height: size,
      borderRadius: "50%",
      border: `${ring}px solid ${GOLD}`,
      background: "radial-gradient(circle at 50% 30%, #4a3322 0%, #2a1d14 55%, #0c0a08 100%)",
      boxShadow: `0 0 0 ${ring}px #140e09, 0 0 0 ${ring + 1}px rgba(232, 184, 90, 0.35), 0 ${px(1 / 16)} ${px(1 / 6)} rgba(0, 0, 0, 0.55)`,
    },
    monogram: {
      fontFamily: '"Cinzel", serif',
      fontWeight: 600,
      fontSize: px(0.46),
      lineHeight: 1,
      color: GOLD,
      textShadow: "0 2px 2px rgba(0, 0, 0, 0.75)",
      userSelect: "none",
    },
    image: { ...fill, width: "100%", height: "100%", objectFit: "cover", transition: "opacity 0.2s" },
    shade: {
      ...fill,
      pointerEvents: "none",
      boxShadow: `inset 0 0 0 1px rgba(0, 0, 0, 0.6), inset 0 ${px(1 / 14)} ${px(1 / 5)} rgba(0, 0, 0, 0.45)`,
    },
  };
}
