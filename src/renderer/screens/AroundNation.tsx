import type { AnalyzeResult, PollTeamView } from "../../../electron/api-types";

// Around the Nation — the national picture. Phase 1: the media-poll Top 25 with
// week-over-week movement, and the user's own team pinned below when it sits
// outside the 25. National stat leaders and recruiting-class rankings are
// in-season sections (no data until games are played) shown as placeholders.

function Movement({ m }: { m: number }): React.JSX.Element {
  if (m > 0) return <span className="nat-mv is-up" aria-label={`up ${m}`}>▲ {m}</span>;
  if (m < 0) return <span className="nat-mv is-down" aria-label={`down ${-m}`}>▼ {-m}</span>;
  return <span className="nat-mv is-flat" aria-label="no change">—</span>;
}

function PollRow({ t }: { t: PollTeamView }): React.JSX.Element {
  return (
    <div className={`nat-row${t.isUser ? " is-user" : ""}`}>
      <span className="nat-rank">{t.rank}</span>
      <Movement m={t.movement} />
      <span className="nat-team">
        {t.name}
        {t.isUser ? <span className="nat-you">You</span> : null}
      </span>
      <span className="nat-ovr">OVR {t.ovr}</span>
    </div>
  );
}

export function AroundNation({ data }: { data: AnalyzeResult }): React.JSX.Element {
  const n = data.nation;

  return (
    <div className="wrap nation">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Dynasty Almanac</span>
          <span className="r">{data.season} · {data.stage} Edition</span>
        </div>
        <h1 className="title">Around the Nation</h1>
        <p className="dek">The national picture — where the country's Top 25 stands, and how your program measures up.</p>
      </header>

      <div className="sec">
        National Top 25
        <div className="l" />
        <span className="sec-note">Media Poll</span>
      </div>
      {n.poll.length === 0 ? (
        <p className="ov-empty">The national poll isn't available in this save.</p>
      ) : (
        <div className="nat-poll">
          {n.poll.map((t) => <PollRow t={t} key={t.teamIndex} />)}
          {n.userEntry ? (
            <>
              <div className="nat-gap" aria-hidden="true">⋯</div>
              <PollRow t={n.userEntry} />
            </>
          ) : null}
        </div>
      )}

      <div className="sec">
        National Leaders
        <div className="l" />
        <span className="sec-note">In-season</span>
      </div>
      <p className="ov-empty">
        Passing yards & TDs, rushing yards & TDs, receptions, receiving yards & TDs, tackles, TFL, sacks, and interceptions populate here once games are played.
      </p>

      <div className="sec">
        Top 25 Recruiting Classes
        <div className="l" />
        <span className="sec-note">In-season</span>
      </div>
      <p className="ov-empty">
        Class rankings with Verbal, Hard Commit, and Signed counts populate as the recruiting cycle runs (all classes read unranked in the preseason).
      </p>

      <footer>
        The Top 25 and its movement come straight from your save's media poll. National statistical leaders and recruiting-class rankings join once the season is underway.
      </footer>
    </div>
  );
}
