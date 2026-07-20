import { useState } from "react";
import type { AnalyzeResult, GameView } from "../../../electron/api-types";
import { asStatus, statusColor, statusGlyph } from "../components/status";

// The Dynasty Hub — the weekly snapshot / landing screen. Stitches the five
// detail screens together and adds the season: team momentum, upcoming-game
// matchup previews, recent results, and a full clickable schedule. Every figure
// is computed upstream; this is presentation. Status colors follow the shared
// DATAVIZ rule (never shown without their label).

const PHASE_LABEL: Record<string, string> = { rebuild: "Rebuild", ascending: "Ascending", contender: "Contender" };
const TILT_LABEL: Record<string, string> = { recruiting: "Recruiting NIL", split: "Split", roster: "Roster NIL" };
const CAT: Record<string, { label: string; stripe: string }> = {
  urgent: { label: "Urgent", stripe: "var(--s-crit)" },
  opportunity: { label: "Opportunity", stripe: "var(--s-good)" },
  roster: { label: "Roster", stripe: "var(--s-thin)" },
  recruiting: { label: "Recruiting", stripe: "var(--gold)" },
  program: { label: "Program", stripe: "var(--garnet)" },
};

const rankLabel = (r: number): string => (r > 0 && r <= 25 ? `#${r}` : "Unranked");
const streakLabel = (s: number): string => (s > 0 ? `Won ${s}` : s < 0 ? `Lost ${-s}` : "—");

function Kpi({ num, label, onClick }: { num: React.ReactNode; label: string; onClick?: () => void }): React.JSX.Element {
  const inner = (
    <>
      <span className="ov-kpi-num">{num}</span>
      <span className="ov-kpi-lbl">{label}</span>
    </>
  );
  return onClick ? <button type="button" className="ov-kpi is-link" onClick={onClick}>{inner}</button> : <div className="ov-kpi">{inner}</div>;
}

function Panel({ title, onClick, children }: { title: string; onClick?: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="ov-panel">
      <div className="ov-panel-h">
        <span>{title}</span>
        <div className="l" />
        {onClick ? <button type="button" className="ov-more" onClick={onClick}>View →</button> : null}
      </div>
      {children}
    </section>
  );
}

/** An attention-colored unit tile (Offense/Defense/ST/Class Pulse). */
function UnitTile({ name, status, score, detail }: { name: string; status: string; score: number | null; detail: string }): React.JSX.Element {
  const s = asStatus(status);
  const c = statusColor(s);
  return (
    <div className="ts-unit" style={{ borderTopColor: c }}>
      <span className="ts-unit-name">{name}</span>
      <span className="ts-unit-status" style={{ color: c }}>
        <span aria-hidden="true">{statusGlyph(s)}</span> {status}
      </span>
      {score != null ? <span className="ts-unit-score">{score}</span> : null}
      {detail ? <span className="ts-unit-detail">{detail}</span> : null}
    </div>
  );
}

/** One game as a card: a played result, or an unplayed matchup preview. */
function GameCard({ g }: { g: GameView }): React.JSX.Element {
  const fav = g.preview.edge > 0;
  const edgeText = g.preview.edge === 0 ? "Even matchup" : fav ? `Favored +${g.preview.edge}` : `Underdog ${g.preview.edge}`;
  return (
    <div className="gc">
      <div className="gc-top">
        <span className="gc-wk">Wk {g.week}</span>
        <span className="gc-meta">{g.network && g.network !== "TBD" ? g.network : "TBD"}{g.date ? ` · ${g.date}` : ""}</span>
      </div>
      <div className="gc-opp">
        <span className="gc-loc">{g.home ? "vs" : "@"}</span>
        {g.preview.oppRank > 0 && g.preview.oppRank <= 25 ? <span className="gc-rank">#{g.preview.oppRank}</span> : null}
        <span className="gc-name">{g.opponent}</span>
      </div>
      {g.played ? (
        <div className={`gc-result ${g.result === "W" ? "is-w" : g.result === "L" ? "is-l" : ""}`}>
          {g.result} {g.teamScore}–{g.oppScore}
        </div>
      ) : (
        <div className="gc-preview">
          <span className={`gc-edge ${fav ? "is-fav" : g.preview.edge === 0 ? "is-even" : "is-dog"}`}>{edgeText}</span>
          <span className="gc-ovr">
            OVR {g.preview.teamOvr}–{g.preview.oppOvr} · OFF {g.preview.teamOff} v DEF {g.preview.oppDef} · DEF {g.preview.teamDef} v OFF {g.preview.oppOff}
          </span>
        </div>
      )}
    </div>
  );
}

/** One row in the full-season schedule modal. */
function ScheduleRow({ g }: { g: GameView }): React.JSX.Element {
  return (
    <div className="hub-srow">
      <span className="hub-srow-wk">Wk {g.week}</span>
      <span className="hub-srow-opp">
        <span className="gc-loc">{g.home ? "vs" : "@"}</span>
        {g.preview.oppRank > 0 && g.preview.oppRank <= 25 ? <span className="gc-rank">#{g.preview.oppRank}</span> : null}
        {g.opponent}
      </span>
      {g.played ? (
        <span className={`hub-srow-res ${g.result === "W" ? "is-w" : g.result === "L" ? "is-l" : ""}`}>{g.result} {g.teamScore}–{g.oppScore}</span>
      ) : (
        <span className={`hub-srow-res ${g.preview.edge > 0 ? "is-fav" : g.preview.edge < 0 ? "is-dog" : "is-even"}`}>
          {g.preview.edge === 0 ? "Even" : g.preview.edge > 0 ? `+${g.preview.edge}` : `${g.preview.edge}`} · OVR {g.preview.oppOvr}
        </span>
      )}
      <span className="hub-srow-net">{g.network && g.network !== "TBD" ? g.network : "TBD"}</span>
    </div>
  );
}

export function Overview({ data, onNavigate }: { data: AnalyzeResult; onNavigate: (tab: string) => void }): React.JSX.Element {
  const [schedOpen, setSchedOpen] = useState(false);
  const p = data.gmPlan;
  const rec = data.recruiting;
  const sc = data.schedule;
  const topTargets = rec.recruits.slice(0, 4);
  const topBrief = data.briefing.items.slice(0, 3);
  const topOffer = p.nil.offers[0];
  // Portal focus comes from the board plan (rail 2 board composition), same source
  // as the GM tab's "The Class" — not the old classPlan, so the two tabs agree.
  const portalSlots = (data.boardPlan?.slots ?? []).filter((s) => s.channel === "portal");

  return (
    <div className="wrap ov">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Dynasty Hub</span>
          <span className="r">
            {data.season} · {data.stage} · Wk {data.week}
            <span className="ov-phase">{PHASE_LABEL[p.nil.phase] ?? p.nil.phase}</span>
          </span>
        </div>
        <div className="hub-titlerow">
          <h1 className="title">Dynasty Hub</h1>
          <button type="button" className="hub-cal" onClick={() => setSchedOpen(true)} aria-label="Open full season schedule">
            <span aria-hidden="true">🗓</span> Schedule
          </button>
        </div>
        <div className="hub-momentum">
          <span className="hub-mom-stat"><b>{sc.record.wins}–{sc.record.losses}{sc.record.ties ? `–${sc.record.ties}` : ""}</b> record</span>
          <span className="hub-mom-stat"><b>{rankLabel(sc.rank)}</b> media poll</span>
          <span className="hub-mom-stat"><b>{streakLabel(sc.streak)}</b> streak</span>
          <span className="hub-mom-stat"><b>{sc.teamOvr}</b> team OVR</span>
        </div>
      </header>

      {/* KPI row */}
      <div className="ov-kpis">
        <Kpi num={p.verdict.remaining.toLocaleString()} label={`pts to deploy · grade ${p.verdict.grade}`} onClick={() => onNavigate("blueprint")} />
        <Kpi num={p.verdict.tierName.replace(" Facility", "")} label={`facilities · ${p.verdict.ceiling} ceiling`} onClick={() => onNavigate("gm")} />
        <Kpi num={`#${p.verdict.prestige}`} label="program prestige" />
        <Kpi num={rec.onBoard} label="recruits on board" onClick={() => onNavigate("warroom")} />
        <Kpi num={`${p.nil.recruitSuggested.toLocaleString()}/${p.nil.recruitBudget.toLocaleString()}`} label={`recruit NIL · ${p.nil.recruitFunded} funded`} onClick={() => onNavigate("gm")} />
      </div>

      {/* Upcoming games (matchup previews) */}
      <Panel title="Upcoming Games" onClick={() => setSchedOpen(true)}>
        {sc.next.length === 0 ? (
          <p className="ov-empty">No games left on the schedule.</p>
        ) : (
          <div className="hub-games">{sc.next.map((g, i) => <GameCard g={g} key={i} />)}</div>
        )}
      </Panel>

      {/* Recent results */}
      <Panel title="Recent Results" onClick={() => setSchedOpen(true)}>
        {sc.last.length === 0 ? (
          <p className="ov-empty">The season hasn't kicked off — results land here after Week 1.</p>
        ) : (
          <div className="hub-games">{[...sc.last].reverse().map((g, i) => <GameCard g={g} key={i} />)}</div>
        )}
      </Panel>

      {/* Team Summary — unit rollups + class pulse, over the per-group detail */}
      <Panel title="Team Summary" onClick={() => onNavigate("ledger")}>
        <div className="ts-units">
          {data.summary.units.map((u) => (
            <UnitTile
              key={u.key}
              name={u.name}
              status={u.status}
              score={u.score}
              detail={u.neediest && u.neediest.status !== u.status ? `Watch ${u.neediest.group} (${u.neediest.status})` : ""}
            />
          ))}
          <UnitTile
            name="Class Pulse"
            status={data.summary.classPulse.status}
            score={null}
            detail={
              data.summary.classPulse.needsTotal === 0
                ? "No open needs"
                : `${data.summary.classPulse.needsCovered}/${data.summary.classPulse.needsTotal} needs on the board`
            }
          />
        </div>
        <div className="ov-heat">
          {data.groups.map((g) => {
            const s = asStatus(g.status);
            return (
              <div className="ov-heat-cell" key={g.group} title={`${g.name} — ${g.status}`}>
                <span className="ov-heat-glyph" style={{ color: statusColor(s) }} aria-hidden="true">{statusGlyph(s)}</span>
                <span className="ov-heat-grp">{g.group}</span>
                <span className="ov-heat-st" style={{ color: statusColor(s) }}>{g.status}</span>
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="ov-grid">
        {/* Dynasty Points */}
        <Panel title="Dynasty Points" onClick={() => onNavigate("blueprint")}>
          <div className="ov-bars">
            {p.points.lines.map((l) => (
              <div className="ov-bar" key={l.key}>
                <span className="ov-bar-lbl">{l.label}</span>
                <span className="ov-bar-rail"><i style={{ width: `${l.pct}%` }} /></span>
                <span className="ov-bar-val">{l.points.toLocaleString()} · {l.pct}%</span>
              </div>
            ))}
          </div>
          <p className="ov-alloc">{data.blueprint.allocationCall}</p>
        </Panel>

        {/* GM highlights */}
        <Panel title="The GM — this cycle" onClick={() => onNavigate("gm")}>
          <ul className="ov-list">
            <li><span className="ov-k">NIL tilt</span><span className="ov-v">{TILT_LABEL[p.nil.tilt] ?? p.nil.tilt}</span></li>
            {topOffer ? <li><span className="ov-k">Top offer</span><span className="ov-v"><span className="ov-pos">{topOffer.position}</span> {topOffer.name} · {topOffer.amount}</span></li> : null}
            <li><span className="ov-k">Hours</span><span className="ov-v">{p.hours.total.toLocaleString()}/wk · {p.hours.cap} cap</span></li>
            {portalSlots.length > 0 ? <li><span className="ov-k">Portal</span><span className="ov-v">{portalSlots.slice(0, 4).map((s) => s.name).join(" · ")} ({data.boardPlan?.portalTotal ?? 0})</span></li> : null}
          </ul>
        </Panel>
      </div>

      <div className="ov-grid">
        {/* Recruiting Focus */}
        <Panel title="Recruiting Focus" onClick={() => onNavigate("warroom")}>
          {topTargets.length === 0 ? (
            <p className="ov-empty">No recruits on your board yet.</p>
          ) : (
            <div className="ov-targets">
              {topTargets.map((r, i) => (
                <div className="ov-target" key={i}>
                  <span className="ov-target-pri">{r.priority}</span>
                  <span className="ov-target-who"><span className="ov-pos">{r.position}</span> {r.name}</span>
                  {r.suggestedNil.tag === "ask" || r.suggestedNil.tag === "push" ? <span className="ov-target-nil">NIL {r.suggestedNil.amount}</span> : null}
                  <span className="ov-target-win">{r.winPct}%</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Briefing */}
        <Panel title="The Briefing — this week" onClick={() => onNavigate("briefing")}>
          {topBrief.length === 0 ? (
            <p className="ov-empty">No briefing items this week.</p>
          ) : (
            <ul className="ov-brief">
              {topBrief.map((it, i) => (
                <li key={i}>
                  <span className="ov-brief-cat" style={{ color: (CAT[it.category] ?? CAT.program).stripe }}>{(CAT[it.category] ?? CAT.program).label}</span>
                  <span className="ov-brief-title">{it.title}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Full-season schedule modal */}
      {schedOpen ? (
        <div className="hub-modal" onClick={() => setSchedOpen(false)} role="presentation">
          <div className="hub-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Season schedule">
            <div className="hub-modal-h">
              <span>{data.team} · {data.season} Schedule <span className="hub-modal-rec">{sc.record.wins}–{sc.record.losses}</span></span>
              <button type="button" className="hub-modal-x" onClick={() => setSchedOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="hub-sched">
              {sc.games.map((g, i) => <ScheduleRow g={g} key={i} />)}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
