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

/** Development-trait → factor value. */
export const DEV_VALUE: Record<string, number> = {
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

// Position groups a recruit's position maps into for the need lookup are shared
// with the roster engine (POSITION_TO_GROUP in config.ts).
export type { GroupKey };
