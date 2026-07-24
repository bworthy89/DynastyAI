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

/** Draft (early-declare) risk — a returning JUNIOR with a high projected OVR may
 *  leave for the NFL a year early: attrition BEYOND the graduation clock. EA's
 *  AbsoluteGoProChance reads -1 in preseason, so this falls back to OVR bands
 *  until that field is plumbed through parser→domain. */
export const DRAFT_RISK_OVR = { med: 84, high: 88 };

/** Portal (playing-time) risk — a usable player buried below his group's target
 *  depth is a transfer-portal flight risk. `minOverall` filters walk-on-level
 *  depth we wouldn't miss; a player is "buried" by how many spots his OVR rank
 *  sits past the group target (the projected rotation): >= med spots → med risk,
 *  >= high spots → high. Heuristic until AbsoluteTransferChance is plumbed in. */
export const PORTAL_RISK = { minOverall: 72, buriedSpots: { med: 1, high: 3 } };
