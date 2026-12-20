import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import { markAt, worldToMap, type MapMark, type MinimapRoad, type MinimapSource, type PlaceState } from "./minimapSource";
import "./minimap.css";

const TAU = Math.PI * 2;
const FRAME_MS = 100;
const RIM = 12;
const HIT_RADIUS = 12;
const GLYPH_FONT = '600 15px "Cinzel", Georgia, serif';

const INK = "#0c0a08";
const CREAM = "#efe3c8";
const GOLD = "#e8b85a";
const EMBER = "#ff9a3c";
const GOOD = "#7fcf8e";

const STATE_TEXT: Record<PlaceState, string> = {
  locked: "Locked",
  available: "Quest available",
  active: "Quest in progress",
  done: "Completed",
};
const DRAW_ORDER: Record<PlaceState, number> = { locked: 0, done: 1, available: 2, active: 3 };

type Ctx = CanvasRenderingContext2D;

/**
 * Round town map for the HUD's top-right corner. A static backdrop canvas sits under the N plate and a live
 * canvas above it, so a place pinned due north is never hidden. Paints ~10×/s outside React; only hover re-renders.
 */
export function Minimap({ source, size = 200 }: { source: MinimapSource; size?: number }) {
  const backRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const sourceRef = useRef(source);
  const marksRef = useRef<MapMark[]>([]);
  const [hover, setHover] = useState<MapMark | null>(null);

  useEffect(() => { sourceRef.current = source; }, [source]);

  useEffect(() => {
    const painter = createPainter(backRef.current!, liveRef.current!, size);
    const tick = () => { if (!document.hidden) marksRef.current = painter.draw(sourceRef.current); };
    tick();
    const id = setInterval(tick, FRAME_MS);
    return () => clearInterval(id);
  }, [size]);

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const hit = markAt(marksRef.current, e.clientX - box.left, e.clientY - box.top, HIT_RADIUS) ?? null;
    setHover((prev) => (prev?.place.id === hit?.place.id && prev?.place.state === hit?.place.state ? prev : hit));
  };

  return (
    <div className="minimap" style={{ width: size, height: size }}>
      <canvas ref={backRef} className="minimap-canvas" style={{ width: size, height: size }} aria-hidden="true" />
      <svg className="minimap-north" viewBox="0 0 24 26" aria-hidden="true">
        <path d="M3 2.5h18v10c0 5-3.9 8.6-9 11.2C6.9 21.1 3 17.5 3 12.5z" />
        <text x="12" y="12">N</text>
      </svg>
      <canvas
        ref={liveRef}
        className="minimap-canvas"
        style={{ width: size, height: size }}
        role="img"
        aria-label="Town map"
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
      />
      {hover && (
        <div className={`minimap-tip ${hover.place.state}`} role="tooltip" style={{ left: hover.u, top: hover.v }}>
          <b>{hover.place.label}</b>
          <span>{STATE_TEXT[hover.place.state]}</span>
        </div>
      )}
    </div>
  );
}

function createPainter(back: HTMLCanvasElement, live: HTMLCanvasElement, size: number) {
  const ctx = live.getContext("2d")!;
  const face = size / 2 - RIM;
  let ratio = 0;
  let backKey = "";
  // Canvas text never triggers a webfont download on its own.
  document.fonts.load(GLYPH_FONT, "!?").catch(() => undefined);

  const toMap = (x: number, z: number, bounds: number) => {
    const p = worldToMap(x, z, bounds, face * 2);
    return { u: p.u + RIM, v: p.v + RIM };
  };

  return {
    draw(source: MinimapSource): MapMark[] {
      const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      if (dpr !== ratio) {
        ratio = dpr;
        backKey = "";
        for (const c of [back, live]) c.width = c.height = Math.round(size * dpr);
      }
      const roads = source.roads();
      const key = `${source.bounds}|${JSON.stringify(roads)}`;
      if (key !== backKey) {
        paintBackdrop(back, size, dpr, source.bounds, roads);
        backKey = key;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const marks = source.places().map((place) => ({ place, ...toMap(place.x, place.z, source.bounds) }));
      [...marks].sort((a, b) => DRAW_ORDER[a.place.state] - DRAW_ORDER[b.place.state]).forEach((m) => paintPlace(ctx, m));
      const player = source.player();
      paintPlayer(ctx, toMap(player.x, player.z, source.bounds), player.heading);
      return marks;
    },
  };
}

/** Everything that changes only with the roads: parchment, roads, edge shading, ticks and the iron rim. */
function paintBackdrop(canvas: HTMLCanvasElement, size: number, dpr: number, bounds: number, roads: MinimapRoad[]) {
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const mid = size / 2;
  const face = mid - RIM;
  ctx.save();
  ctx.beginPath();
  ctx.arc(mid, mid, face, 0, TAU);
  ctx.clip();
  paintParchment(ctx, mid, face);
  paintRoads(ctx, roads, mid, face / bounds);
  paintEdgeShade(ctx, mid, face);
  ctx.restore();
  paintTicks(ctx, mid, face);
  paintRim(ctx, mid, face);
}

function paintParchment(ctx: Ctx, mid: number, face: number) {
  const light = ctx.createRadialGradient(mid - face * 0.3, mid - face * 0.35, face * 0.05, mid, mid, face * 1.05);
  light.addColorStop(0, "#41321f");
  light.addColorStop(0.55, "#2e2418");
  light.addColorStop(1, "#1a130c");
  ctx.fillStyle = light;
  ctx.fillRect(mid - face, mid - face, face * 2, face * 2);
  // Seeded, so the grain is identical whenever the backdrop is rebuilt.
  const rand = seeded(11);
  for (let i = 0; i < 6; i++) {
    const x = mid + (rand() - 0.5) * face * 1.6;
    const y = mid + (rand() - 0.5) * face * 1.6;
    const r = face * (0.2 + rand() * 0.3);
    const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, rand() < 0.5 ? "rgba(96, 68, 38, 0.16)" : "rgba(8, 5, 2, 0.2)");
    stain.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = stain;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 900; i++) {
    const s = 0.5 + rand();
    ctx.fillStyle = rand() < 0.5 ? "rgba(239, 227, 200, 0.05)" : "rgba(0, 0, 0, 0.14)";
    ctx.fillRect(mid - face + rand() * face * 2, mid - face + rand() * face * 2, s, s);
  }
}

function paintRoads(ctx: Ctx, roads: MinimapRoad[], mid: number, scale: number) {
  // Roads are clipped by the disc, not pinned to the edge like places, so a road leaving the map keeps its line.
  ctx.beginPath();
  for (const r of roads) strip(ctx, mid + r.x1 * scale, mid + r.z1 * scale, mid + r.x2 * scale, mid + r.z2 * scale, Math.max(2, r.width * scale));
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(10, 7, 4, 0.75)";
  ctx.stroke();
  ctx.fillStyle = "#5d4932";
  ctx.fill();
}

/** A closed rectangle of `width` around the segment a→b. */
function strip(ctx: Ctx, ax: number, ay: number, bx: number, by: number, width: number) {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = (-(by - ay) / len) * (width / 2);
  const ny = ((bx - ax) / len) * (width / 2);
  ctx.moveTo(ax + nx, ay + ny);
  ctx.lineTo(bx + nx, by + ny);
  ctx.lineTo(bx - nx, by - ny);
  ctx.lineTo(ax - nx, ay - ny);
  ctx.closePath();
}

function paintEdgeShade(ctx: Ctx, mid: number, face: number) {
  const shade = ctx.createRadialGradient(mid, mid, face * 0.7, mid, mid, face);
  shade.addColorStop(0, "rgba(0, 0, 0, 0)");
  shade.addColorStop(1, "rgba(0, 0, 0, 0.6)");
  ctx.fillStyle = shade;
  ctx.fillRect(mid - face, mid - face, face * 2, face * 2);
}

/** Compass ticks round the inside of the rim; north is left free for the N plate. */
function paintTicks(ctx: Ctx, mid: number, face: number) {
  ctx.beginPath();
  for (let i = 1; i < 24; i++) {
    const a = (i / 24) * TAU - Math.PI / 2;
    const inner = face - (i % 6 === 0 ? 7 : i % 2 === 0 ? 4.5 : 3);
    ctx.moveTo(mid + Math.cos(a) * inner, mid + Math.sin(a) * inner);
    ctx.lineTo(mid + Math.cos(a) * face, mid + Math.sin(a) * face);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(232, 184, 90, 0.4)";
  ctx.stroke();
}

function paintRim(ctx: Ctx, mid: number, face: number) {
  const outer = mid - 0.5;
  const iron = ctx.createLinearGradient(mid - outer, mid - outer, mid + outer * 0.6, mid + outer);
  iron.addColorStop(0, "#747d8b");
  iron.addColorStop(0.4, "#3a3f47");
  iron.addColorStop(1, "#14161a");
  ctx.beginPath();
  ctx.arc(mid, mid, outer, 0, TAU);
  ctx.arc(mid, mid, face, 0, TAU, true);
  ctx.fillStyle = iron;
  ctx.fill();
  ring(ctx, mid, outer - 0.5, 1, INK);
  ring(ctx, mid, face, 1.5, INK);
  ring(ctx, mid, outer - 2.2, 1, "rgba(232, 184, 90, 0.85)");
  ring(ctx, mid, face + 2, 1, "rgba(232, 184, 90, 0.85)");
  for (let i = 1; i < 8; i++) rivet(ctx, mid, (face + outer) / 2, (i / 8) * TAU - Math.PI / 2);
}

function ring(ctx: Ctx, mid: number, r: number, width: number, color: string) {
  ctx.beginPath();
  ctx.arc(mid, mid, r, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function rivet(ctx: Ctx, mid: number, r: number, angle: number) {
  const x = mid + Math.cos(angle) * r;
  const y = mid + Math.sin(angle) * r;
  const shine = ctx.createRadialGradient(x - 0.6, y - 0.6, 0.2, x, y, 1.9);
  shine.addColorStop(0, "#c9ccd1");
  shine.addColorStop(0.5, "#5d636c");
  shine.addColorStop(1, "#1b1d21");
  ctx.beginPath();
  ctx.arc(x, y, 1.9, 0, TAU);
  ctx.fillStyle = shine;
  ctx.fill();
}

function paintPlace(ctx: Ctx, { place, u, v }: MapMark) {
  switch (place.state) {
    case "locked":
      return disc(ctx, u, v, 3.5, "#8d877b");
    case "done":
      disc(ctx, u, v, 7, "#18231a");
      return check(ctx, u, v);
    case "available":
      disc(ctx, u, v, 8.5, GOLD);
      return glyph(ctx, "!", u, v);
    case "active":
      glow(ctx, u, v, 17, "255, 154, 60", 0.45);
      disc(ctx, u, v, 8.5, EMBER);
      return glyph(ctx, "?", u, v);
  }
}

function disc(ctx: Ctx, u: number, v: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(u, v + 1, r + 2, 0, TAU);
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(u, v, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function glyph(ctx: Ctx, text: string, u: number, v: number) {
  ctx.font = GLYPH_FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  ctx.fillStyle = INK;
  ctx.fillText(text, u, v + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

function check(ctx: Ctx, u: number, v: number) {
  ctx.beginPath();
  ctx.moveTo(u - 3.4, v + 0.3);
  ctx.lineTo(u - 1, v + 2.7);
  ctx.lineTo(u + 3.6, v - 2.5);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = GOOD;
  ctx.stroke();
}

/** A soft, static halo — never pulsed (the owner is glare sensitive). */
function glow(ctx: Ctx, u: number, v: number, r: number, rgb: string, alpha: number) {
  const g = ctx.createRadialGradient(u, v, 0, u, v, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.beginPath();
  ctx.arc(u, v, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
}

function paintPlayer(ctx: Ctx, { u, v }: { u: number; v: number }, heading: number) {
  glow(ctx, u, v, 14, "239, 227, 200", 0.28);
  ctx.save();
  ctx.translate(u, v);
  ctx.rotate(heading);
  ctx.beginPath();
  ctx.moveTo(0, -8.5);
  ctx.lineTo(6.5, 6.5);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6.5, 6.5);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.restore();
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
