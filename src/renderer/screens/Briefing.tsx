import type { AnalyzeResult, BriefingItemView } from "../../../electron/api-types";

// The Weekly Coach Briefing — the landing view. The engine finds the candidate
// signals from the roster, recruiting board, and blueprint; with a key, the LLM
// curates the five that matter and voices them. Category is engine-assigned, so
// the chip/stripe severity is always honest (never LLM-chosen).

const CAT: Record<BriefingItemView["category"], { label: string; stripe: string }> = {
  urgent: { label: "Urgent", stripe: "var(--s-crit)" },
  opportunity: { label: "Opportunity", stripe: "var(--s-good)" },
  roster: { label: "Roster warning", stripe: "var(--s-thin)" },
  recruiting: { label: "Recruiting", stripe: "var(--gold)" },
  program: { label: "Program", stripe: "var(--garnet)" },
};

export function Briefing({ data }: { data: AnalyzeResult }): React.JSX.Element {
  const b = data.briefing;

  return (
    <div className="wrap briefing">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Dynasty Almanac</span>
          <span className="r">
            {data.season} · {data.stage} Edition
          </span>
        </div>
        <h1 className="title">The Weekly Briefing</h1>
        <p className="dek">
          {b.header || `${data.team} — ${data.stage} Briefing`} — the handful of things worth your attention before you
          advance.
        </p>
      </header>

      <div className="sec">
        This Week's Priorities
        <div className="l" />
        <span className="sec-note">
          {b.hasPrior && b.priorLabel ? `Changes since ${b.priorLabel}` : "First look at this dynasty"}
        </span>
      </div>

      {b.items.length === 0 ? (
        <div className="notice">
          <div className="notice-h">Nothing pressing</div>
          <p className="notice-body">Your roster and board are steady this week. Advance when you're ready.</p>
        </div>
      ) : (
        <div className="bf-list">
          {b.items.map((it, i) => (
            <article className="bf-item" key={i} style={{ animationDelay: `${i * 55}ms`, borderLeftColor: CAT[it.category].stripe }}>
              <div className="bf-item-head">
                <span className="bf-chip" style={{ color: CAT[it.category].stripe }}>
                  {CAT[it.category].label}
                </span>
                <h2 className="bf-title">{it.title}</h2>
              </div>
              <p className="bf-body">{it.body}</p>
            </article>
          ))}
        </div>
      )}

      <footer>
        Every item is computed from your save — recruiting influence, roster health, and your Dynasty Points.{" "}
        {b.usingLlm
          ? "GPT-5.6 selected the ones that matter this week and wrote them from those numbers."
          : "The briefing is assembled locally. Add an API key in settings to have GPT-5.6 curate and voice it."}
        {!b.hasPrior ? " Advance a week and reopen to unlock week-over-week changes — lead flips, new commits, injuries." : ""}
      </footer>
    </div>
  );
}
