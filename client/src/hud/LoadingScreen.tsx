import { useEffect, useState } from "react";
import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./loading.css";

export const LOADING_FADE_MS = 600;
const TIP_MS = 5000;

export const LINUX_TIPS: readonly string[] = [
  "Every file has an owner, a group and permissions.",
  "pwd tells you where you are. cd takes you somewhere else.",
  "ls -l shows who may read, write or run each file.",
  "Press Tab to finish a file name for you.",
  "Ctrl+C stops a command that runs too long.",
  "man shows the manual for almost any command. Press q to leave it.",
  "A path that starts with / begins at the root of the system.",
  "sudo runs one command as the administrator. Use it with care.",
];

const STAGES: readonly [upTo: number, text: string][] = [
  [25, "Laying the cobblestones"],
  [55, "Raising the houses"],
  [85, "Lighting the lanterns"],
  [99, "Waking the townsfolk"],
  [100, "Welcome to Linux Town"],
];

/** Full-screen night-town loader. `progress` is 0..1. Once `done`, it fades out and then renders nothing. */
export function LoadingScreen({ progress, done }: { progress: number; done: boolean }) {
  const fadedOut = useFadedOut(done);
  const tip = useRotatingIndex(LINUX_TIPS.length, TIP_MS, !done);
  if (fadedOut) return null;

  const percent = Math.round(Math.min(Math.max(progress, 0), 1) * 100) || 0;
  const stage = STAGES.find(([upTo]) => percent <= upTo)![1];
  return (
    <div className={`loading-screen${done ? " is-done" : ""}`} aria-busy={!done}>
      <NightTown />
      <div className="loading-content">
        <header className="loading-titles">
          <h1 className="loading-title">DevOps Quest</h1>
          <div className="loading-rule" aria-hidden="true"><span /></div>
          <p className="loading-subtitle">Linux Town</p>
        </header>
        <section className="loading-footer">
          <div className="loading-status">
            <span>{stage}</span>
            <span className="loading-percent">{percent}%</span>
          </div>
          <div className="loading-bar" role="progressbar" aria-label="Loading Linux Town"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <div className="loading-bar-fill" style={{ width: `${percent}%` }} />
          </div>
          <div className="loading-tip">
            <span className="loading-tip-label">Linux tip</span>
            <p key={tip} className="loading-tip-text">{LINUX_TIPS[tip]}</p>
          </div>
        </section>
      </div>
    </div>
  );
}

function useFadedOut(done: boolean): boolean {
  const [faded, setFaded] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setFaded(true), LOADING_FADE_MS);
    return () => {
      clearTimeout(timer);
      setFaded(false);
    };
  }, [done]);
  return done && faded;
}

function useRotatingIndex(length: number, ms: number, running: boolean): number {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * length));
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % length), ms);
    return () => clearInterval(timer);
  }, [length, ms, running]);
  return index;
}

type Roof = "gable" | "spire" | "keep";
/** [x, width, wall height, roof height, roof] in a 1600×320 viewBox whose ground is y = 320. */
type Building = readonly [number, number, number, number, Roof];

const GROUND = 320;
const FAR: readonly Building[] = [
  [-40, 120, 150, 50, "gable"], [90, 90, 190, 60, "gable"], [190, 60, 250, 90, "spire"], [260, 130, 170, 55, "gable"],
  [400, 100, 205, 60, "gable"], [520, 170, 230, 22, "keep"], [545, 40, 270, 70, "spire"], [650, 40, 265, 70, "spire"],
  [700, 120, 180, 55, "gable"], [830, 110, 210, 60, "gable"], [950, 140, 165, 50, "gable"], [1100, 90, 200, 60, "gable"],
  [1200, 120, 175, 55, "gable"], [1330, 60, 240, 90, "spire"], [1400, 130, 185, 55, "gable"], [1540, 110, 160, 50, "gable"],
];
const NEAR: readonly Building[] = [
  [-20, 150, 120, 70, "gable"], [125, 62, 190, 115, "spire"], [195, 130, 100, 62, "gable"], [330, 112, 138, 72, "gable"],
  [450, 140, 84, 56, "gable"], [598, 110, 56, 42, "gable"], [938, 110, 50, 40, "gable"], [1056, 150, 100, 66, "gable"],
  [1214, 64, 214, 125, "spire"], [1286, 140, 122, 74, "gable"], [1434, 104, 94, 60, "gable"], [1546, 120, 142, 78, "gable"],
];

function outline([x, w, h, r, roof]: Building): string {
  const top = GROUND - h;
  if (roof === "keep") {
    const merlon = w / 9;
    return `M${x} ${GROUND}V${top - r}` + `h${merlon}v${r}h${merlon}v${-r}`.repeat(4) + `h${merlon}V${GROUND}Z`;
  }
  const eave = roof === "spire" ? 7 : 6;
  return `M${x} ${GROUND}V${top}H${x - eave}L${x + w / 2} ${top - r}L${x + w + eave} ${top}H${x + w}V${GROUND}Z`;
}

/** Lit windows: one per narrow building, two per wide one; every third building sleeps. */
function windows([x, w, h, , roof]: Building, i: number, size: number): string {
  if (roof === "keep" || i % 3 === 2 || h < 50) return "";
  const rect = (fx: number, fy: number) => `M${x + w * fx - size / 2} ${GROUND - h * fy}h${size}v${size * 1.5}h${-size}Z`;
  return roof === "spire" || w < 120 ? rect(0.5, 0.62) : rect(0.3, 0.66) + rect(0.7, 0.5);
}

const ROW = `M-100 ${GROUND}V${GROUND - 14}H1700V${GROUND}Z`;
const FAR_D = FAR.map(outline).join("");
const FAR_LIT = FAR.map((b, i) => windows(b, i, 6)).join("");
const NEAR_D = ROW + NEAR.map(outline).join("");
const NEAR_LIT = NEAR.map((b, i) => windows(b, i, 11)).join("");

function NightTown() {
  return (
    <div className="loading-sky" aria-hidden="true">
      <div className="loading-stars" />
      <div className="loading-moon" />
      <svg className="loading-town" viewBox="0 0 1600 320" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="dq-loading-mist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9ab8ff" stopOpacity="0" />
            <stop offset="1" stopColor="#9ab8ff" stopOpacity="0.16" />
          </linearGradient>
          <filter id="dq-loading-glow" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <path className="loading-town-far" d={FAR_D} />
        <path className="loading-town-far-lit" d={FAR_LIT} />
        <rect x="-100" y="120" width="1800" height="200" fill="url(#dq-loading-mist)" />
        <path className="loading-town-near" d={NEAR_D} />
        <path className="loading-town-lit" d={NEAR_LIT} filter="url(#dq-loading-glow)" />
      </svg>
      <div className="loading-mist" />
    </div>
  );
}
