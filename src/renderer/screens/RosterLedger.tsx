import type { AnalyzeResult } from "../../../electron/api-types";
import { LedgerEntry } from "./LedgerEntry";

// The Program Ledger — a faithful port of docs/design/mockup-almanac.html fed by
// the real AnalyzeResult. STATS ARE HONEST: only figures the engine actually
// computes are shown (roster size, program health, group count, season/stage).
// Prestige / national rank / win-loss from the mockup are placeholders v1 does
// not compute, so they are omitted, not faked.

export function RosterLedger({
  data,
  onReopen,
}: {
  data: AnalyzeResult;
  onReopen: () => void;
}): React.JSX.Element {
  // Sort a copy so we never mutate the engine's group order.
  const ranked = [...data.groups].sort((a, b) => b.score - a.score);

  // Program Health = rounded average of the group scores (computed, not invented).
  const health =
    ranked.length > 0
      ? Math.round(ranked.reduce((sum, g) => sum + g.score, 0) / ranked.length)
      : 0;

  const provenance = data.usingLlm
    ? "Scouting notes written by Claude."
    : "Scouting notes generated locally.";

  return (
    <div className="wrap ledger">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Dynasty Almanac</span>
          <span className="r">
            {data.season} · {data.stage} Edition
          </span>
        </div>
        <div className="mast-head">
          <h1 className="title">The Program Ledger</h1>
          <button type="button" className="ghost-btn" onClick={onReopen}>
            Open another save…
          </button>
        </div>
        <p className="dek">
          A position-by-position reckoning of what {data.team} has, and what it is about to lose.
        </p>
        <div className="stats">
          <div className="stat">
            <div className="n">{data.rosterSize}</div>
            <div className="l">On Roster</div>
          </div>
          <div className="stat">
            <div className="n">{health}</div>
            <div className="l">Program Health</div>
          </div>
          <div className="stat">
            <div className="n">{ranked.length}</div>
            <div className="l">Position Groups</div>
          </div>
          <div className="stat">
            <div className="n">{data.season}</div>
            <div className="l">Season</div>
          </div>
        </div>
      </header>

      <div className="sec">
        By Strength of Position Group
        <div className="l" />
        <span className="sec-note">now → +2yr: returning players only</span>
      </div>

      <div className="entries">
        {ranked.map((g, i) => (
          <LedgerEntry key={g.group} group={g} rank={i + 1} index={i} />
        ))}
      </div>

      <footer>
        Health is graded 0–100 from starter quality, depth, backup quality, and eligibility. The
        two-year arc counts <em>returning players only</em> — incoming recruits are not yet figured
        in, so a group can be replenished by signings the ledger cannot see. {provenance}
      </footer>
    </div>
  );
}
