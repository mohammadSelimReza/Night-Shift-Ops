import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import { Portrait } from "./Portrait";
import { rankFor, xpLabel } from "./rank";
import "./badge.css";

/** Top-left badge: portrait medallion, name, rank and XP toward the next rank. */
export function PlayerBadge({ xp, name = "Keeper", portraitId = "player" }: { xp: number; name?: string; portraitId?: string }) {
  const rank = rankFor(xp);
  const percent = rank.progress * 100;
  return (
    <section className="player-badge" aria-label={`${name}, ${rank.name}`}>
      <div className="pb-medallion">
        <Portrait id={portraitId} name={name} size={80} />
      </div>
      <div className="pb-plate">
        <p className="pb-name">{name}</p>
        <div className="pb-meta">
          <span className="pb-rank">{rank.name}</span>
          {/* The badge's only text containing "XP": the e2e smoke test finds it with getByText("XP"). */}
          <span className="pb-xp-text">{xpLabel(xp)}</span>
        </div>
        <div className="pb-xp" role="progressbar" aria-label="Rank progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
          <span className="pb-xp-track">
            {/* Keyed by rank so a promotion starts a fresh bar instead of sweeping backwards. */}
            <span key={rank.index} className="pb-xp-fill" style={{ width: `${percent}%` }} />
          </span>
        </div>
      </div>
    </section>
  );
}
