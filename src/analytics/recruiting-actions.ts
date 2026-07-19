import { HOURS_POOL, PROSPECT_CAP, ACTIONS, ACTION_TYPE_ALIASES, type HoursWindow, type RecruitAction } from "./recruiting-actions-config.js";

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

// ── Self-verification: reconcile assumed costs against real feedback entries ──

/** One observed action from a save's RecruitingActionFeedbackEntry rows. */
export interface ActionObservation {
  type: string; // the save's RecruitingActionType
  hours: number; // that entry's HoursSpent
}

export interface ActionReconciliation {
  action: RecruitAction;
  assumed: number; // the config's cost
  observed: number; // the most common HoursSpent the game actually charged
  samples: number;
  agrees: boolean;
}

/** Most-frequent value (first-seen wins ties). */
function mode(nums: number[]): number {
  const counts = new Map<number, number>();
  let best = nums[0];
  let bestCount = 0;
  for (const n of nums) {
    const c = (counts.get(n) ?? 0) + 1;
    counts.set(n, c);
    if (c > bestCount) {
      bestCount = c;
      best = n;
    }
  }
  return best;
}

/**
 * Compare the game's real per-action HoursSpent (from feedback entries) against
 * the assumed config costs. 0-hour entries (offer / schedule-visit log 0, billed
 * separately) and unrecognized action types are ignored. Lets the app self-verify
 * — and eventually adopt — the unconfirmed scout/offer/visit costs from real play.
 */
export function reconcileActionCosts(observations: ActionObservation[]): ActionReconciliation[] {
  const byAction = new Map<RecruitAction, number[]>();
  for (const o of observations) {
    if (!(o.hours > 0)) continue;
    const action = ACTION_TYPE_ALIASES[String(o.type).toLowerCase()];
    if (!action) continue;
    const list = byAction.get(action) ?? [];
    list.push(o.hours);
    byAction.set(action, list);
  }
  const out: ActionReconciliation[] = [];
  for (const [action, hoursList] of byAction) {
    const observed = mode(hoursList);
    out.push({ action, assumed: ACTIONS[action].hours, observed, samples: hoursList.length, agrees: observed === ACTIONS[action].hours });
  }
  return out;
}
