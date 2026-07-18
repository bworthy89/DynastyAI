import type { AnalyzeResult, GmPlanView } from "../../../electron/api-types";

// The AI GM — one integrated season plan. Every number is engine-computed from
// the save (the Dynasty Points split, facility tier, class shape, hour weights);
// the prose is the GM's reasoning (Claude, or deterministic). Sections are tagged
// with the Dynasty calendar stage each move becomes actionable, and the stage
// you're in right now is highlighted.

const STAGE_LABEL: Record<string, string> = {
  preseason: "Preseason",
  regular: "Regular Season",
  bowl: "Bowl Season",
  offseason: "End of Season",
  other: "Any time",
};

function StageChip({ when, current }: { when: string; current: string }): React.JSX.Element {
  const now = when === current;
  return <span className={`gm-when${now ? " is-now" : ""}`}>{STAGE_LABEL[when] ?? when}{now ? " · now" : ""}</span>;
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
        <p className="gm-prose">{p.points.prose}</p>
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
        <p className="gm-prose">{p.facilities.prose}</p>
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
        <p className="gm-prose">{p.staff.prose}</p>
        <p className="gm-aside">
          Separate currency: your coach <strong>{p.staff.coachName}</strong>
          {p.staff.coachArchetype ? ` (${p.staff.coachArchetype})` : ""} upgrades via Coach Points, not Dynasty Points — and only your own tree.
        </p>
      </Section>

      {/* Recruiting class */}
      <Section title="The Class" when="regular" current={cur} note={`~${p.recruitingClass.totalTransfers} transfers to plug now, ~${p.recruitingClass.totalHs} high-school recruits for the two-year outlook.`}>
        <div className="gm-split">
          <div className="gm-split-col">
            <div className="gm-split-h">
              Transfers <span className="gm-when">End of Season</span>
            </div>
            {p.recruitingClass.transfers.length === 0 ? (
              <p className="gm-empty">No immediate holes — your starters are set for this year.</p>
            ) : (
              p.recruitingClass.transfers.map((s, i) => (
                <div className="gm-slot" key={i}>
                  <span>{s.group}</span>
                  <span className="gm-slot-n">×{s.count}</span>
                </div>
              ))
            )}
          </div>
          <div className="gm-split-col">
            <div className="gm-split-h">
              High-School Recruits <span className="gm-when">Regular Season</span>
            </div>
            {p.recruitingClass.hsRecruits.length === 0 ? (
              <p className="gm-empty">No looming two-year holes to pre-empt.</p>
            ) : (
              p.recruitingClass.hsRecruits.map((s, i) => (
                <div className="gm-slot" key={i}>
                  <span>{s.group}</span>
                  <span className="gm-slot-n">×{s.count}</span>
                </div>
              ))
            )}
          </div>
        </div>
        <p className="gm-prose">{p.recruitingClass.prose}</p>
      </Section>

      {/* Hours */}
      <Section title="Recruiting Hours" when="regular" current={cur} note={`${p.hours.total.toLocaleString()} hours/week to spread across your board.`}>
        {p.hours.allocations.length === 0 ? (
          <p className="gm-empty">Load your recruiting board and the GM will weight your hours across it.</p>
        ) : (
          <div className="gm-hours">
            {p.hours.allocations.map((a, i) => (
              <div className="gm-hour" key={i}>
                <span className="gm-hour-num">{a.hours}</span>
                <span className="gm-hour-who">
                  <span className="gm-hour-pos">{a.position}</span> {a.name}
                </span>
                <span className="gm-hour-meta">
                  pri {a.priority} · win {a.winPct}%
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="gm-prose">{p.hours.prose}</p>
      </Section>

      {/* NIL */}
      <Section title="NIL" when="regular" current={cur}>
        <div className="gm-nil">
          <div className="gm-nil-row">
            <span className="gm-nil-tag">Recruit NIL <span className="gm-when">Regular Season</span></span>
            <p>{p.nil.recruitStrategy}</p>
          </div>
          <div className="gm-nil-row">
            <span className="gm-nil-tag">Roster NIL <span className="gm-when">End of Season</span></span>
            <p>{p.nil.rosterStrategy}</p>
          </div>
        </div>
        <p className="gm-prose">{p.nil.prose}</p>
      </Section>

      <footer>
        Every figure — the point split, your facility tier and ceiling, the class shape, the hour weights — is computed from your save.{" "}
        {p.usingLlm
          ? "Claude wrote the GM's reasoning from those numbers."
          : "The reasoning is generated locally; add an API key in settings to have Claude voice it."}{" "}
        Exact NIL dollar amounts and transfer specifics populate once those in-season windows open.
      </footer>
    </div>
  );
}
