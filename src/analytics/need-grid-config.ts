// Tuning knobs for the 4-year Need-Grid projection (src/analytics/need-grid.ts).
// Pure data. Several are heuristics to tune once real EA development / attrition
// outcomes are observed. See docs/plans/2026-07-19-recruiting-engine-redesign.md §3.

/** Projection horizon in years. 4 = the college eligibility clock, so every
 *  current player's graduation lands in-window (Sr→yr1, Jr→yr2, So→yr3, Fr→yr4).
 *  A one-line knob if we ever revisit 3 or 5. */
export const PROJECTION_YEARS = 4;

/** How firm a projected year's depth call is — confidence decays with distance.
 *  Years past the horizon fall back to the last (most speculative) entry. */
export type Confidence = "firm" | "soft" | "speculative";
export const CONFIDENCE_BY_YEAR: Record<number, Confidence> = {
  1: "firm",
  2: "firm",
  3: "soft",
  4: "speculative",
};

/** A hole's opening year routes it to a recruiting channel. Only a hole opening
 *  NEXT season (Yr 1) is urgent enough for the portal (immediate impact); a hole
 *  with any runway (Yr 2+) is better filled by a HS recruit who develops into it.
 *  Years <= this go portal; later years go HS. Lower = more HS-weighted — HS is
 *  the volume pipeline, the portal a small NIL-heavy supplement for crises. */
export const PORTAL_THROUGH_YEAR = 1;

/** Annual OVR growth by development trait (heuristic — EA hasn't published a
 *  curve), scaled by the facilities-grade multiplier below. */
export const DEV_GROWTH_PER_YEAR: Record<string, number> = {
  College_Star: 4,
  College_Impact: 3,
  Normal: 1.5,
};

/** Facilities grade (F..A, normalized 0..1) scales development between these. */
export const FACILITIES_DEV_MULT = { min: 0.8, max: 1.3 };

/** Scholarship roster limit — the ceiling for the top-line class-size target. */
export const ROSTER_LIMIT = 85;
