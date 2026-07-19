import { ANALYZE_STEPS, type AnalyzeStepId } from "../../../electron/api-types";

// The staged loading checklist, driven by real "analyze:progress" events from the
// main process. Steps before the current one read as done, the current one is
// active, later ones pending. Used on the cover (initial load) and, compactly, in
// the top nav during a refresh — one component so both stay in step.
export function LoadingSteps({
  current,
  hasKey,
  variant = "cover",
}: {
  current: AnalyzeStepId | null;
  hasKey: boolean;
  variant?: "cover" | "inline";
}): React.JSX.Element {
  // Before the first event lands, treat step 0 as active so nothing flashes empty.
  const idx = current ? Math.max(0, ANALYZE_STEPS.findIndex((s) => s.id === current)) : 0;

  return (
    <ol className={`load-steps steps-${variant}`} role="status" aria-live="polite">
      {ANALYZE_STEPS.map((step, i) => {
        const state = i < idx ? "done" : i === idx ? "active" : "pending";
        return (
          <li key={step.id} className={`load-step ${state}`}>
            <span className="load-glyph" aria-hidden="true" />
            <span className="load-label">
              {step.label}
              {step.llm && hasKey && variant === "cover" ? <span className="load-llm"> · GPT-5.6</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
