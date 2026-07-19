import type { AnalyzeResult } from "../../../electron/api-types";
import { LedgerEntry } from "./LedgerEntry";

// Health band → status-ramp class suffix (tokens --s-elite … --s-crit).
const OS_CLASS: Record<string, string> = {
  Elite: "elite", Good: "good", Adequate: "adeq", Thin: "thin", Critical: "crit",
};

// The Program Ledger — a faithful port of docs/design/mockup-almanac.html fed by
// the real AnalyzeResult. STATS ARE HONEST: only figures the engine actually
// computes are shown (roster size, program health, group count, season/stage).
// Prestige / national rank / win-loss from the mockup are placeholders v1 does
// not compute, so they are omitted, not faked.

export function RosterLedger({ data }: { data: AnalyzeResult }): React.JSX.Element {
  // Sort a copy so we never mutate the engine's group order.
  const ranked = [...data.groups].sort((a, b) => b.score - a.score);
  // The 4-year Need-Grid, keyed by group, feeds each entry's trajectory arc.
  const ngByGroup = new Map((data.needGrid ?? []).map((n) => [n.group, n]));

  // Program Health = rounded average of the group scores (computed, not invented).
  const health =
    ranked.length > 0
      ? Math.round(ranked.reduce((sum, g) => sum + g.score, 0) / ranked.length)
      : 0;

  const provenance = data.usingLlm
    ? "Scouting notes written by GPT-5.6."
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
        <h1 className="title">The Program Ledger</h1>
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
        <span className="sec-note">returning players only · four-year outlook below</span>
      </div>

      <div className="entries">
        {ranked.map((g, i) => (
          <LedgerEntry key={g.group} group={g} needGrid={ngByGroup.get(g.group)} rank={i + 1} index={i} />
        ))}
      </div>

      {data.needGrid?.length ? (
        <>
      <div className="sec">
        Four-Year Outlook
        <div className="l" />
        <span className="sec-note">returning roster only · when a group thins, recruit portal (now) or HS (develop)</span>
      </div>

      <div className="outlook">
        <table className="outlook-tab">
          <thead>
            <tr>
              <th>Group</th>
              <th>Yr 1</th>
              <th>Yr 2</th>
              <th>Yr 3</th>
              <th>Yr 4</th>
              <th>First need</th>
              <th>Recruit via</th>
            </tr>
          </thead>
          <tbody>
            {data.needGrid.map((g) => (
              <tr key={g.group}>
                <td className="og">{g.name}</td>
                {g.years.map((y) => (
                  <td
                    key={y.year}
                    className={`os os-${OS_CLASS[y.status] ?? "adeq"}`}
                    title={`${y.status} · ${y.projectedDepth} on roster · ${y.confidence} confidence`}
                  >
                    <span className="os-s">{y.status}</span>
                    <span className="os-n">{y.projectedDepth}</span>
                  </td>
                ))}
                <td className="ny">{g.firstNeedYear ? `Yr ${g.firstNeedYear}` : "—"}</td>
                <td>
                  {g.channelHint ? (
                    <span className={`chan chan-${g.channelHint}`}>
                      {g.channelHint === "portal" ? "Portal" : "High School"}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      ) : null}

      <footer>
        Health is graded 0–100 from starter quality, depth, backup quality, and eligibility. The
        four-year outlook counts <em>returning players only</em> — incoming recruits are not yet figured
        in, so a group can be replenished by signings the ledger cannot see. {provenance}
      </footer>
    </div>
  );
}
