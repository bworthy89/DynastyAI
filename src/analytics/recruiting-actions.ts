import { HOURS_POOL, PROSPECT_CAP, type HoursWindow } from "./recruiting-actions-config.js";

// Pure accessors over the recruiting action-economy config. No I/O, no clock —
// safe for the deterministic engine. See recruiting-actions-config.ts for the data.

const clampStars = (s: number): number => Math.max(0, Math.min(5, s));
const toHalfStar = (s: number): number => Math.round(s * 2) / 2;

/**
 * Fallback weekly recruiting-hours pool for a prestige (0..5 stars) × calendar
 * window, from the lookup table. The app prefers the live pool
 * (RecruitingBoard.RecruitingHoursTotal); this covers projection ("what would I
 * get at another prestige?") and a missing live value. Stars are snapped to the
 * nearest half-star and clamped into range.
 */
export function hoursPoolFor(stars: number, window: HoursWindow): number {
  const key = toHalfStar(clampStars(stars));
  const row = HOURS_POOL.find((r) => r.stars === key) ?? HOURS_POOL[HOURS_POOL.length - 1];
  return row[window];
}

export interface CapOpts {
  scholarship?: boolean;
  alwaysBeCrootin?: boolean;
}

/**
 * Per-prospect weekly hour cap: 50 base, 55 with a scholarship offered, 70 with
 * the Always Be Crootin' ability (which supersedes the scholarship bump). Binds
 * the sticky influence/pitch bucket; visits sit outside it (offCap).
 */
export function hoursCap(opts: CapOpts = {}): number {
  if (opts.alwaysBeCrootin) return PROSPECT_CAP.alwaysBeCrootin;
  if (opts.scholarship) return PROSPECT_CAP.withScholarship;
  return PROSPECT_CAP.base;
}
