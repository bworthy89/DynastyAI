import type { AnalyzeResult } from "../../../electron/api-types";

// The Program Blueprint — a roster-aware Dynasty Points allocation recommendation.
// Every % traces to a computed signal (see src/analytics/blueprint.ts); the split
// is honestly framed as guidance, since EA hasn't published the real point math.

// Categorical (identity) colors — one per allocation line, muted to the palette.
// These are NOT status colors; they only distinguish the four categories.
const LINE_COLOR: Record<string, string> = {
  facilities: "var(--garnet)",
  rosterNil: "var(--gold)",
  recruitsNil: "var(--s-good)",
  staff: "var(--faint)",
};

export function Blueprint({ data }: { data: AnalyzeResult }): React.JSX.Element {
  const b = data.blueprint;
  const top = b.lines.find((l) => l.key === b.topLineKey);

  return (
    <div className="wrap blueprint">
      <header className="mast">
        <div className="eyebrow">
          <span>The {data.team} Dynasty Almanac</span>
          <span className="r">
            {data.season} · {data.stage} Edition
          </span>
        </div>
        <h1 className="title">The Program Blueprint</h1>
        <p className="dek">
          Where your Dynasty Points create the most value this cycle —{" "}
          <strong>{b.remaining.toLocaleString()}</strong> of {b.budget.toLocaleString()} points left to
          allocate.
        </p>
      </header>

      {top ? (
        <div className="bp-callout">
          <span className="bp-callout-mark" aria-hidden="true">
            ▶
          </span>
          Biggest marginal gain: <strong>{top.label}</strong> — {top.reason}
        </div>
      ) : null}

      {/* The exact allocation, stated plainly (LLM-voiced with a key). */}
      <div className="bp-call">
        <div className="bp-call-h">
          The Allocation
          <span className={`bp-call-src ${b.allocationSource === "llm" ? "is-llm" : ""}`}>
            {b.allocationSource === "llm" ? "GPT-5.6" : "computed"}
          </span>
        </div>
        <p className="bp-call-body">{b.allocationCall}</p>
      </div>

      <div className="sec">
        Recommended Allocation
        <div className="l" />
        <span className="sec-note">{b.remaining.toLocaleString()} points · sums exactly</span>
      </div>

      <div className="bp-lines">
        {b.lines.map((l, i) => (
          <div className="bp-line" key={l.key} style={{ animationDelay: `${i * 60}ms` }}>
            <div className="bp-line-head">
              <span className="bp-line-label" style={{ color: LINE_COLOR[l.key] ?? "var(--ink)" }}>
                {l.label}
              </span>
              <span className="bp-line-amt">
                {l.points.toLocaleString()}
                <span className="bp-line-pct"> pts · {l.pct}%</span>
              </span>
            </div>
            <div className="bp-rail">
              <i style={{ width: `${l.pct}%`, background: LINE_COLOR[l.key] ?? "var(--muted)" }} />
            </div>
            <p className="bp-reason">{l.reason}</p>
          </div>
        ))}
      </div>

      <footer>
        Your budget is earned from your program's My School grades and coach-contract goals, and
        unspent points don't roll over to next season. {b.note}
      </footer>
    </div>
  );
}
