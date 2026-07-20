import type { AnalyzeResult, GmPlanView } from "../../../electron/api-types";

// The AI GM — one integrated season plan. Every number is engine-computed from
// the save (the Dynasty Points split, facility tier, class shape, hour weights);
// the prose is the GM's reasoning (the LLM, or deterministic). Sections are tagged
// with the Dynasty calendar stage each move becomes actionable, and the stage
// you're in right now is highlighted.

const STAGE_LABEL: Record<string, string> = {
  preseason: "Preseason",
  regular: "Regular Season",
  bowl: "Bowl Season",
  offseason: "End of Season",
  other: "Any time",
};

const NIL_PHASE_LABEL: Record<string, string> = {
  rebuild: "a rebuild",
  ascending: "ascending",
  contender: "a contender",
};

const NIL_TILT_LABEL: Record<string, string> = {
  recruiting: "Tilt Recruiting",
  split: "Split",
  roster: "Tilt Roster",
};

const NIL_OFFER_TAG: Record<string, string> = { ask: "at ask", push: "push", hold: "hold", none: "—" };

const COST_LABEL: Record<string, string> = {
  scout: "Scout", offer: "Offer", visit: "Visit", socialMedia: "Social Media",
  dm: "DM", friendsFamily: "Friends & Family", softSell: "Soft Sell",
  hardSell: "Hard Sell", sway: "Sway", sendTheHouse: "Send the House",
};

function StageChip({ when, current }: { when: string; current: string }): React.JSX.Element {
  const now = when === current;
  return <span className={`gm-when${now ? " is-now" : ""}`}>{STAGE_LABEL[when] ?? when}{now ? " · now" : ""}</span>;
}

/** The GM's prose, demoted behind a toggle so the numbers lead. */
function GmTake({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <details className="gm-take">
      <summary>GM's take</summary>
      <p>{children}</p>
    </details>
  );
}

function Section({
  title,
  when,
  current,
  note,
  children,
}: {
  title: string;
  when: string;
  current: string;
  note?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="gm-sec">
      <div className="sec">
        {title}
        <div className="l" />
        <StageChip when={when} current={current} />
      </div>
      {note ? <p className="gm-note">{note}</p> : null}
      {children}
    </section>
  );
}

export function GmOffice({ data }: { data: AnalyzeResult }): React.JSX.Element {
  const p: GmPlanView = data.gmPlan;
  const cur = p.stageKey;

  return (
    <div className="wrap gm">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Front Office</span>
          <span className="r">
            {data.season} · {p.stageLabel} Edition
          </span>
        </div>
        <h1 className="title">The GM</h1>
        <p className="dek">{p.verdict.thesis}</p>
      </header>

      <div className="gm-verdict">
        <div className="gm-vstat">
          <span className="gm-vnum">{p.verdict.remaining.toLocaleString()}</span>
          <span className="gm-vlbl">points to deploy · grade {p.verdict.grade}</span>
        </div>
        <div className="gm-vstat">
          <span className="gm-vnum">{p.verdict.tierName.replace(" Facility", "")}</span>
          <span className="gm-vlbl">facilities · {p.verdict.ceiling} ceiling</span>
        </div>
        <div className="gm-vstat">
          <span className="gm-vnum">#{p.verdict.prestige}</span>
          <span className="gm-vlbl">program prestige</span>
        </div>
      </div>

      {/* Dynasty Points */}
      <Section title="Dynasty Points" when="other" current={cur}>
        <div className="gm-lines">
          {p.points.lines.map((l) => (
            <div className="gm-line" key={l.key}>
              <span className="gm-line-label">{l.label}</span>
              <span className="gm-line-bar">
                <i style={{ width: `${l.pct}%` }} />
              </span>
              <span className="gm-line-val">
                {l.pct}% · {l.points.toLocaleString()} pts
              </span>
            </div>
          ))}
        </div>
        <GmTake>{p.points.prose}</GmTake>
      </Section>

      {/* Facilities */}
      <Section
        title="Facilities"
        when="offseason"
        current={cur}
        note={`${p.facilities.tierName} · ${p.facilities.ceiling} ceiling · ${p.facilities.slots} equipment slots · ${p.facilities.maintenanceReserve} reserved for upkeep${p.facilities.canUpgrade ? ` · can climb to ${p.facilities.nextTier} (${p.facilities.nextCeiling} ceiling)` : " · top tier"}`}
      >
        <div className="gm-chips">
          {p.facilities.effectPriorities.map((e) => (
            <span className="gm-chip" key={e.key}>
              <strong>{e.label}</strong> — {e.why}
            </span>
          ))}
        </div>
        <GmTake>{p.facilities.prose}</GmTake>
      </Section>

      {/* Staff */}
      <Section title="Staff" when="preseason" current={cur} note={`${p.staff.supportSlots} support-staff slots (Preseason). Coordinators are hired at Bowl Season.`}>
        <div className="gm-coaches">
          {p.staff.coordinators.map((c) => (
            <div className="gm-coach" key={c.role}>
              <span className="gm-coach-role">{c.role}</span>
              <span className="gm-coach-name">{c.name}</span>
              <span className="gm-coach-meta">
                {c.specialty} · {c.archetype} · prestige {c.prestige} · {c.yearsLeft}yr left
              </span>
            </div>
          ))}
        </div>
        <div className="gm-chips">
          {p.staff.supportPriorities.map((e) => (
            <span className="gm-chip" key={e.key}>
              <strong>{e.label}</strong> — {e.why}
            </span>
          ))}
        </div>
        <GmTake>{p.staff.prose}</GmTake>
      </Section>

      {/* Coach Points — the user's own coach tree (separate currency) */}
      {data.coach.present ? (
        <Section
          title="Coach Points"
          when="other"
          current={cur}
          note={`${data.coach.name} · ${data.coach.archetype}${data.coach.specialty ? ` · ${data.coach.specialty}` : ""} · Level ${data.coach.level} · ${data.coach.prestige} — a separate currency, your own coach's tree only${data.coach.newToProgram ? " · you just took the job (talents carry over)" : ""}.`}
        >
          <div className="cp-stats">
            <div className="cp-stat"><span className="cp-num">{data.coach.points}</span><span className="cp-lbl">points to spend</span></div>
            <div className="cp-stat"><span className="cp-num">{data.coach.totalPurchasable}</span><span className="cp-lbl">talents open now</span></div>
            <div className="cp-stat"><span className="cp-num">{data.coach.unlockedTrees}/{data.coach.unlockedTrees + data.coach.lockedTrees}</span><span className="cp-lbl">trees unlocked</span></div>
            <div className="cp-stat"><span className="cp-num">{data.coach.totalSpent}</span><span className="cp-lbl">points invested</span></div>
          </div>
          {data.coach.activeTreeName ? (
            <div className="cp-focus">
              <span className="cp-focus-tree">
                {data.coach.activeTreeName} tree
                {data.coach.activeTierCost > 0 ? (
                  <span className="cp-focus-cost">
                    {data.coach.activeTreeFlat ? `${data.coach.activeTierCost} CP each` : `from ${data.coach.activeTierCost} CP / tier`}
                  </span>
                ) : null}
              </span>
              {data.coach.focusBranches.length > 0 ? (
                <span className="cp-focus-branches">
                  <span className="cp-focus-label">target</span>
                  {data.coach.focusBranches.map((b) => (
                    <span className="cp-focus-chip" key={b}>{b}</span>
                  ))}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="cp-rec">
            <span className="cp-rec-tag">
              The Call
              <span className={`bp-call-src ${data.coach.usingLlm ? "is-llm" : ""}`}>{data.coach.usingLlm ? "GPT-5.6" : "computed"}</span>
            </span>
            <p className="cp-rec-body">{data.coach.prose}</p>
          </div>
        </Section>
      ) : null}

      {/* Recruiting class — Board Composition (the "how many" rail): class size
          from open roster spots + a Need-Grid-driven HS/portal split, 35-capped. */}
      {data.boardPlan ? (
        <Section
          title="The Class"
          when="regular"
          current={cur}
          note={`Sign ~${data.boardPlan.classSize} this cycle (${data.boardPlan.openSpots} open roster spots) — ${data.boardPlan.portalTotal} portal + ${data.boardPlan.hsTotal} high-school targets on the board (35 max).`}
        >
          <div className="gm-split">
            <div className="gm-split-col">
              <div className="gm-split-h">
                Portal Targets <span className="gm-when">Offseason · immediate</span>
              </div>
              {data.boardPlan.slots.filter((s) => s.channel === "portal").length === 0 ? (
                <p className="gm-empty">No immediate holes to reload via the portal.</p>
              ) : (
                data.boardPlan.slots
                  .filter((s) => s.channel === "portal")
                  .map((s, i) => (
                    <div className="gm-slot" key={i}>
                      <span className="gm-slot-grp">{s.name}</span>
                      <span className="gm-slot-reason">needed by Yr {s.needYear}</span>
                      <span className="gm-slot-n">×{s.count}</span>
                    </div>
                  ))
              )}
            </div>
            <div className="gm-split-col">
              <div className="gm-split-h">
                High-School Recruits <span className="gm-when">In-season · develop</span>
              </div>
              {data.boardPlan.slots.filter((s) => s.channel === "hs").length === 0 ? (
                <p className="gm-empty">No later-year holes to pre-empt with HS recruits.</p>
              ) : (
                data.boardPlan.slots
                  .filter((s) => s.channel === "hs")
                  .map((s, i) => (
                    <div className="gm-slot" key={i}>
                      <span className="gm-slot-grp">{s.name}</span>
                      <span className="gm-slot-reason">develop for Yr {s.needYear}</span>
                      <span className="gm-slot-n">×{s.count}</span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </Section>
      ) : null}

      {/* Hours */}
      <Section
        title="Recruiting Hours"
        when="regular"
        current={cur}
        note={`${p.hours.total.toLocaleString()} weekly hours · ${p.hours.cap} max per recruit. This week: ${p.hours.stickyCommitted ?? 0}h locked into sticky actions (influence & pitches auto-repeat) · ${p.hours.available ?? p.hours.total}h free to redeploy (scouting, offers, visits return each week). Shows what's committed + the next action.`}
      >
        {p.hours.allocations.length === 0 ? (
          <p className="gm-empty">Load your recruiting board and the GM will show what's committed to each prospect and the next action to run.</p>
        ) : (
          <>
            <div className="gm-hours-sum">
              <span><strong>{p.hours.stickyCommitted ?? p.hours.allocatedTotal}</strong> hrs locked</span>
              <span><strong>{p.hours.available ?? p.hours.total}</strong> hrs free</span>
              <span><strong>{p.hours.recommendTotal}</strong> hrs recommended</span>
              <span><strong>{p.hours.contestable}</strong> live target{p.hours.contestable === 1 ? "" : "s"}</span>
            </div>
            <div className="gm-hours">
              {p.hours.allocations.map((a, i) => (
                <div className={`gm-hour${!a.recommendLabel ? " is-idle" : ""}${a.locked ? " is-locked" : ""}`} key={i}>
                  <span className="gm-hour-num">{a.recommendLabel ? `${a.recommendHours}h` : "—"}</span>
                  <span className="gm-hour-who">
                    <span className="gm-hour-pos">{a.position}</span> {a.name}
                    {a.locked ? (
                      <span className="gm-lock">locked</span>
                    ) : a.rank > 0 && a.rankSize > 0 ? (
                      <span className={`gm-rank gm-rank-${a.trend}`}>
                        #{a.rank}/{a.rankSize}
                        {a.trend === "up" ? " ▲" : a.trend === "down" ? " ▼" : ""}
                      </span>
                    ) : null}
                    {a.recommendLabel ? (
                      <span className="gm-action">→ {a.recommendLabel}</span>
                    ) : a.recommendNote ? (
                      <span className="gm-hold">{a.recommendNote}</span>
                    ) : null}
                  </span>
                  <span className="gm-hour-meta">
                    {a.stageLabel ? <span className="gm-hour-stage">{a.stageLabel}</span> : null}
                    {a.pitchesLocked ? <span className="gm-hour-gate">pitch @ Top 5</span> : null}
                    {a.allocated > 0 ? <span className="gm-hour-have">have {a.activeActions.join(", ")}</span> : null}
                    {a.nilTag === "ask" || a.nilTag === "push" ? (
                      <span className="gm-hour-nil">NIL {a.nilAmount.toLocaleString()}{a.nilTag === "push" ? "＋" : ""}</span>
                    ) : null}
                    {a.influenceDelta ? (
                      <span className={`gm-hour-inf ${a.influenceDelta > 0 ? "up" : "down"}`}>
                        {a.influenceDelta > 0 ? "+" : ""}{a.influenceDelta} inf
                      </span>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        <GmTake>{p.hours.prose}</GmTake>
        {/* Cost calibration — observed-vs-assumed action costs, learned week over week */}
        {data.costCalibration.length > 0 && (
          <p className="gm-cost-check">
            <span className="gm-cost-check-label">Cost check</span>
            {data.costCalibration.map((c) => (
              <span key={c.action} className={`gm-cost-item${c.agrees ? "" : " is-off"}`}>
                {COST_LABEL[c.action] ?? c.action} {c.observed}h
                {c.agrees ? " ✓" : ` (assumed ${c.assumed})`}
                <span className="gm-cost-n"> ·{c.samples}</span>
              </span>
            ))}
          </p>
        )}
      </Section>

      {/* NIL */}
      <Section
        title="NIL"
        when="regular"
        current={cur}
        note={`One budget, two sides — you usually land OR keep, rarely both. Your program reads as ${NIL_PHASE_LABEL[p.nil.phase]}.`}
      >
        <div className="gm-nil-tilt">
          {(["recruiting", "split", "roster"] as const).map((t) => (
            <span key={t} className={`gm-tilt${p.nil.tilt === t ? " is-on" : ""}`}>
              {NIL_TILT_LABEL[t]}
            </span>
          ))}
        </div>

        {/* Budget envelope (L2) — the Dynasty-Points pool every NIL line draws from */}
        {p.nil.budget && (
          <div className="gm-nil-envelope">
            <span className="gm-env-avail"><strong>{p.nil.budget.available.toLocaleString()}</strong> available</span>
            <span className="gm-env-committed">
              {p.nil.budget.committed.toLocaleString()} committed
              <span className="gm-env-break"> · facilities {p.nil.budget.breakdown.facilityMaintenance.toLocaleString()} · roster {p.nil.budget.breakdown.rosterNil.toLocaleString()} · recruiting {p.nil.budget.breakdown.recruitNil.toLocaleString()}</span>
            </span>
          </div>
        )}

        {/* Recruit NIL — concrete per-target offers */}
        <div className="gm-nil-head">
          <span className="gm-nil-h-title">Recruit NIL <span className="gm-when">Regular Season</span></span>
          <span className="gm-nil-h-budget">
            <strong>{p.nil.recruitSuggested.toLocaleString()}</strong> / {p.nil.recruitBudget.toLocaleString()} pts · {p.nil.recruitFunded} funded
          </span>
        </div>

        {/* Channel split (L5) — one annual pool spent in two windows: HS in-season, portal a reserve */}
        {p.nil.budget && (p.nil.hsNil > 0 || p.nil.portalNil > 0) && (
          <div className="gm-nil-channels">
            <span className="gm-channel is-active">
              <span className="gm-channel-label">High School</span>
              <span className="gm-channel-amt">{p.nil.hsNil.toLocaleString()}</span>
            </span>
            <span className="gm-channel">
              <span className="gm-channel-label">Portal <span className="gm-channel-note">reserve</span></span>
              <span className="gm-channel-amt">{p.nil.portalNil.toLocaleString()}</span>
            </span>
          </div>
        )}
        {p.nil.offers.length > 0 ? (
          <div className="gm-offers">
            {p.nil.offers.map((o, i) => (
              <div className="gm-offer" key={i}>
                <span className="gm-offer-amt">{o.amount}</span>
                <span className="gm-offer-who">
                  <span className="gm-offer-pos">{o.position}</span> {o.name}
                </span>
                <span className={`gm-offer-tag tag-${o.tag}`}>{NIL_OFFER_TAG[o.tag]}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="gm-empty">No recruit-NIL offers to make yet — load your board and its expectations populate here.</p>
        )}
        <GmTake>{p.nil.recruitStrategy}</GmTake>

        {/* Roster NIL — retention budget */}
        <div className="gm-nil-head">
          <span className="gm-nil-h-title">Roster NIL <span className="gm-when">End of Season</span></span>
          <span className="gm-nil-h-budget"><strong>{p.nil.rosterBudget.toLocaleString()}</strong> pts to retain</span>
        </div>
        <GmTake>{p.nil.rosterStrategy}</GmTake>
      </Section>

      <footer>
        Every figure — the point split, your facility tier, the class shape, the hour and NIL allocations — is computed from your save.{" "}
        {p.usingLlm
          ? "GPT-5.6's reasoning sits behind each “GM's take.”"
          : "The reasoning behind each “GM's take” is generated locally; add an API key in settings to have GPT-5.6 voice it."}
      </footer>
    </div>
  );
}
