import { useState } from "react";
import type { AnalyzeResult, RecruitView } from "../../../electron/api-types";
import { StatusBand } from "../components/StatusBand";
import { asStatus } from "../components/status";

// The Recruiting War Room — prospects ranked by program value (talent × need ×
// commit probability × development), each with an explainable "why". The numbers
// come from the engine; the ranking deliberately isn't just star order.

const REC_TONE: Record<string, string> = {
  "Secure now": "pos",
  "Go all-in": "pos",
  Swing: "neutral",
  Reduce: "warn",
  "Drop target": "neg",
};

const starGlyphs = (n: number): string => (n > 0 ? "★".repeat(n) : "—");

const NIL_STATUS_LABEL: Record<string, string> = {
  none: "no offer",
  under: "below ask · weekly drag",
  at: "at ask",
  over: "over ask",
};

/** The engine's suggested NIL offer, in plain language, for the detail panel. */
function suggestedNilText(r: RecruitView): string {
  const s = r.suggestedNil;
  switch (s.tag) {
    case "ask":
      return `${s.amount.toLocaleString()} — at his ${r.nil.expectation.toLocaleString()} expectation`;
    case "push":
      return `${s.amount.toLocaleString()} (${s.pct}%) — push above ask to close a contested race`;
    case "hold":
      return "hold — budget is better spent on higher-priority targets";
    default:
      return "set once he has an NIL expectation";
  }
}

const FACTORS = [
  ["Talent", "talent"],
  ["Need", "need"],
  ["Commit", "commit"],
  ["Dev", "dev"],
] as const;

export function WarRoom({ data }: { data: AnalyzeResult }): React.JSX.Element {
  const board = data.recruiting;
  const preseason = /pre|off/i.test(data.stage);

  return (
    <div className="wrap warroom">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Dynasty Almanac</span>
          <span className="r">
            {data.season} · {data.stage} Edition
          </span>
        </div>
        <h1 className="title">The War Room</h1>
        <p className="dek">
          The recruits on your board, ranked by the program value each would add — not by stars.
          {preseason ? " Assign your hours where they matter most before the season opens." : ""}
        </p>
      </header>

      {board.onBoard === 0 ? (
        <div className="notice">
          <div className="notice-h">Your board is empty</div>
          <p className="notice-body">
            You have no recruits on your board yet. Add targets in-game and they'll be ranked here by program value.
          </p>
        </div>
      ) : (
        <>
          <div className="sec">
            Your Board
            <div className="l" />
            <span className="sec-note">
              {board.onBoard} {board.onBoard === 1 ? "recruit" : "recruits"} · {board.hoursTotal.toLocaleString()} hrs/week
              {" · "}{(data.gmPlan.hours.stickyCommitted ?? 0).toLocaleString()} locked · {(data.gmPlan.hours.available ?? board.hoursTotal).toLocaleString()} free
            </span>
          </div>

          <div className="wr-head" aria-hidden="true">
            <span>Priority</span>
            <span>Prospect</span>
            <span className="wr-c">Win</span>
            <span>Need</span>
            <span>Recommendation</span>
            <span />
          </div>

          <div className="wr-rows">
            {board.recruits.map((r, i) => (
              <WarRoomRow key={`${r.name}-${r.position}-${r.nationalRank}`} r={r} index={i} />
            ))}
          </div>
        </>
      )}

      <footer>
        Priority blends talent, roster need, your commit probability, and development potential — all computed from
        your save. {board.usingLlm ? "Recommendations and rationale are written by GPT-5.6 from those numbers." : "Recommendations are generated locally."} Win % is your influence against the leading rival school. Scheme fit and
        per-recruit hour advice join once you're in-season.
      </footer>
    </div>
  );
}

function WarRoomRow({ r, index }: { r: RecruitView; index: number }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const tone = REC_TONE[r.recommendation] ?? "neutral";

  return (
    <div className="wr-entry" style={{ animationDelay: `${index * 35}ms` }}>
      <div className="wr-row">
        <span className="wr-pri">{r.priority}</span>
        <div className="wr-prospect">
          <div className="wr-name">
            <span className="wr-stars">{starGlyphs(r.stars)}</span>
            <span className="wr-pos">{r.position}</span>
            {r.name}
            {r.stage !== "top10" && r.stage !== "unknown" ? (
              <span className={`wr-stage stage-${r.stage}`}>{r.stageLabel}</span>
            ) : null}
            {r.suggestedNil.tag === "ask" || r.suggestedNil.tag === "push" ? (
              <span className={`wr-nil-sug${r.suggestedNil.tag === "push" ? " is-push" : ""}`} title="Suggested NIL offer this cycle">
                NIL {r.suggestedNil.amount}
                {r.suggestedNil.tag === "push" ? " ↑" : ""}
              </span>
            ) : null}
            {r.nil.floorRaised ? (
              <span className="wr-nil-flag" title="Your offer sits above his original ask — a permanent floor raise that follows him onto the roster.">
                NIL↑
              </span>
            ) : null}
          </div>
          <div className="wr-meta">
            {r.homeState || r.pipeline || "—"} · #{r.nationalRank || "—"} nat · #{r.positionRank || "—"} {r.position}
          </div>
        </div>
        <span className="wr-win">{r.winPct}%</span>
        <span className="wr-need">
          <StatusBand status={asStatus(r.needStatus)} />
        </span>
        <span className={`wr-rec tone-${tone}`}>{r.recommendation}</span>
        <button
          type="button"
          className="wr-why"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide" : "Why"}
          <span className={`disclose${open ? " is-open" : ""}`} aria-hidden="true">
            ›
          </span>
        </button>
      </div>

      {open ? (
        <div className="wr-detail">
          <p className="wr-reason">{r.reason}</p>
          <div className="wr-factors">
            {FACTORS.map(([label, key]) => (
              <div className="wr-factor" key={key}>
                <div className="wr-factor-head">
                  <span>{label}</span>
                  <span>{r.factors[key]}</span>
                </div>
                <div className="wr-factor-rail">
                  <i style={{ width: `${r.factors[key]}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="wr-influence">
            Influence — you {r.influence.you} · {r.influence.topRivalName || "leading rival"} {r.influence.topRival}
            {r.scholarship && r.scholarship !== "None" ? ` · ${r.scholarship}` : ""}
            {r.hoursSpent > 0 ? ` · ${r.hoursSpent} hrs/wk` : ""}
          </div>
          <div className={`wr-nil${r.nil.floorRaised ? " is-warn" : ""}`}>
            {r.nil.offer > 0 || r.nil.expectation > 0 ? (
              <>
                NIL — {r.nil.offer.toLocaleString()} offered / {r.nil.expectation.toLocaleString()} expected
                {r.nil.offerPct > 0 ? ` (${r.nil.offerPct}%)` : ""} · {NIL_STATUS_LABEL[r.nil.status]}
                {r.nil.floorRaised ? " · floor permanently raised" : ""}
              </>
            ) : (
              <>NIL — no offer yet · opens in-season</>
            )}
          </div>
          <div className="wr-nil-suggest">Suggested — {suggestedNilText(r)}</div>
          {r.flip.note ? (
            <div className={`wr-flip${r.flip.locked ? " is-locked" : ""}`}>Commitment — {r.flip.note}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
