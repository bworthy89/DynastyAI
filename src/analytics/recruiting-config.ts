import type { GroupKey } from "./config.js";

// Tunable weights for the recruiting priority model. The priority is a weighted
// geometric mean of four 0..1 factors, so a weak factor genuinely drags the
// score down (a 5-star you don't need or can't win should not rank high) without
// a single zero nuking everything — each factor floors at FACTOR_FLOOR.

/** Geometric-mean weights (need not sum to 1; they are normalized internally). */
export const FACTOR_WEIGHTS: { talent: number; need: number; commit: number; dev: number } = {
  talent: 1.1,
  need: 1.2,
  commit: 1.0,
  dev: 0.7,
};

/** No factor contributes less than this to the product — softens hard zeros. */
export const FACTOR_FLOOR = 0.15;

/** How many ranked prospects the board shows (the rest are summarized as a count). */
export const BOARD_LIMIT = 25;

/** Development-trait → factor value. Keys are real CFB27 TraitDevelopment enum
 *  members (Normal / College_Impact / College_Star / College_Elite); College_Elite
 *  is the top dev tier. Hidden/unknown traits fall back to Normal in devFactor. */
export const DEV_VALUE: Record<string, number> = {
  College_Elite: 1.0,
  College_Star: 1.0,
  College_Impact: 0.75,
  Normal: 0.4,
};

/** Position-group need → 0..1, worse status = higher need. */
export const NEED_BY_STATUS: Record<string, number> = {
  Critical: 1.0,
  Thin: 0.8,
  Adequate: 0.55,
  Good: 0.3,
  Elite: 0.12,
};

/** Recommendation label thresholds on Priority (0..100) and Win % (0..100). */
export const REC_THRESHOLDS = {
  highPriority: 62,
  winnable: 60,
  contested: 35,
};

// ── NIL offer suggestion (fund at expectation, push if needed) ───────────────
// The base suggested offer is a prospect's expected NIL. We only push ABOVE
// expectation for a high-priority target we're not already winning, scaled by
// (how high the priority) × (how contested), capped — so a push appears only
// when both hold, and overpays stay disciplined (they permanently raise floors).

/** Max fraction over expectation the engine will ever suggest (0.40 → 140%). */
export const NIL_PUSH_MAX = 0.4;

/** Below this push fraction it isn't worth permanently raising a floor, so the
 *  offer snaps back to expectation (at-ask). */
export const NIL_PUSH_MIN = 0.05;

/** Win% at/above which a race is "winning enough" that no push is warranted. */
export const NIL_WINNING = 60;

/** Priority band the push scales across (≤LO → no priority boost, ≥HI → full). */
export const NIL_PRI_LO = 50;
export const NIL_PRI_HI = 90;

/** How much heavier a PORTAL slot weighs than an HS slot when splitting the
 *  recruiting-NIL pool across channels — transfer battles are NIL-dominated
 *  (compressed window, motivations already known). 1.5 = a portal target draws
 *  1.5× the NIL a HS target does. Heuristic; tune against real portal outcomes. */
export const PORTAL_NIL_WEIGHT = 1.5;

// Position groups a recruit's position maps into for the need lookup are shared
// with the roster engine (POSITION_TO_GROUP in config.ts).
export type { GroupKey };
