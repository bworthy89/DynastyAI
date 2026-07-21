import {
  ACTIONS,
  GRADE_RANK,
  DEALBREAKER_GRADE_FIELD,
  DEALBREAKER_MIN_GRADE,
  type RecruitAction,
  type HourBucket,
} from "./recruiting-actions-config.js";

// LAYER 6 (core) — the weekly hours-planner primitives: the returned/sticky pool
// split, the dealbreaker gate (partial grade mapping + comparison), and the
// per-recruit next-action recommendation. Pure. The LLM only supplies a priority
// weight; this code does the constraint-respecting selection. The remaining
// integration (wiring into gm-plan's allocateHours + the composition root) rides
// on top. See docs/plans/2026-07-19-recruiting-engine-redesign.md §6.

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const str = (v: unknown): string => (v == null ? "" : String(v));

// ── Returned / sticky split ──────────────────────────────────────────────────

export interface HoursSplit {
  pool: number;
  stickyCommitted: number; // sticky actions auto-repeat → re-consume their hours
  returnedFreed: number; // scout/offer/visit freed up on advance
  available: number; // pool − sticky = hours free to redeploy this week
}

/** Classify one of the board's active actions (from readRecruitActions, which
 *  carries a string key + label) into its returned/sticky bucket, by matching to
 *  a config action. The config's ACTIONS[...].bucket is the single source of the
 *  returned/sticky rule; this maps the board's looser keys onto it. Unmatched →
 *  a cheap sticky influence action (the safe default). */
export function boardActionBucket(key: string, label: string): HourBucket {
  const s = `${key} ${label}`.toLowerCase();
  const ck: RecruitAction = /visit/.test(s)
    ? "visit"
    : /scholar/.test(s)
      ? "offer"
      : /scout/.test(s)
        ? "scout"
        : /hard/.test(s)
          ? "hardSell"
          : /soft/.test(s)
            ? "softSell"
            : /sway/.test(s)
              ? "sway"
              : /house/.test(s)
                ? "sendTheHouse"
                : /friend|family|coach/.test(s)
                  ? "friendsFamily"
                  : /message|\bdm\b/.test(s)
                    ? "dm"
                    : "socialMedia";
  return ACTIONS[ck].bucket;
}

/** The returned/sticky split of the weekly pool across the WHOLE board, summing
 *  the OBSERVED hours on each active action (the real cost the game charged).
 *  Sticky actions auto-repeat and re-consume; returned (scout/offer/visit) free
 *  up on advance → available = pool − sticky. */
export function boardHoursSplit(pool: number, actions: { key: string; label: string; hours: number }[]): HoursSplit {
  let sticky = 0;
  let returned = 0;
  for (const a of actions) {
    if (boardActionBucket(a.key, a.label) === "sticky") sticky += a.hours;
    else returned += a.hours;
  }
  const p = Math.max(0, pool);
  return { pool: p, stickyCommitted: sticky, returnedFreed: returned, available: Math.max(0, p - sticky) };
}

/** Split the refreshed weekly pool by the returned/sticky rule. Sticky actions
 *  auto-repeat and re-consume; returned (scout/offer/visit) hours free up. The
 *  hours actually free to redeploy = pool − sticky commitments. */
export function availableHours(pool: number, active: RecruitAction[]): HoursSplit {
  let sticky = 0;
  let returned = 0;
  for (const a of active) {
    const spec = ACTIONS[a];
    if (!spec) continue;
    if (spec.bucket === "sticky") sticky += spec.hours;
    else returned += spec.hours;
  }
  const p = Math.max(0, pool);
  return { pool: p, stickyCommitted: sticky, returnedFreed: returned, available: Math.max(0, p - sticky) };
}

// ── Dealbreaker gate ─────────────────────────────────────────────────────────

/** The user's My School letter grade in a recruit's dealbreaker category, or null
 *  when the category has no mapped team grade (per-recruit or not-yet-located). */
export function dealbreakerGrade(dealbreaker: string, teamRow: Record<string, unknown>): string | null {
  const field = DEALBREAKER_GRADE_FIELD[dealbreaker];
  if (!field) return null;
  const g = str(teamRow[field]);
  return g in GRADE_RANK ? g : null;
}

/** Does the program satisfy a recruit's dealbreaker? Unmapped category or an
 *  "Invalid"/absent dealbreaker → true (never gate on what we can't read). */
export function meetsDealbreaker(dealbreaker: string, teamRow: Record<string, unknown>, min: string = DEALBREAKER_MIN_GRADE): boolean {
  if (!dealbreaker || dealbreaker === "Invalid") return true;
  const grade = dealbreakerGrade(dealbreaker, teamRow);
  if (grade == null) return true;
  return (GRADE_RANK[grade] ?? 0) >= (GRADE_RANK[min] ?? 0);
}

// ── Per-recruit next action ──────────────────────────────────────────────────

const OFFER_PRIORITY = 55; // don't burn a scholarship slot below this priority
const HOLD_WIN = 70; // above this win% you're a comfortable leader — hold, don't pour
const INTENSITY_HIGH = 0.66;
const INTENSITY_MID = 0.5;
const MOMENTUM_NUDGE = 0.08; // sliding races push a tier harder; gaining ones ease off

export interface RecruitHoursCtx {
  stage: "top10" | "top5" | "top3" | "battle" | "verbal" | "hard" | "signed" | "unknown";
  priority: number; // 0..100
  winPct: number; // 0..100
  hasScholarship: boolean;
  canOffer: boolean; // calendar allows offers (Week 0+, not preseason)
  scouted: boolean;
  dealbreakerOk: boolean; // meetsDealbreaker(...)
  dealbreakerStrong: boolean; // grade well above the minimum → hard-selling it pays
  active: RecruitAction[]; // actions already committed to this recruit
  momentum?: "up" | "down" | "flat"; // week-over-week influence trend — sliding pushes harder
  capRoom?: number; // hours a NEW action may add (per-prospect cap − already committed); default no limit
}

export interface HoursRec {
  action: RecruitAction | null; // null = hold / drop (no fresh hours)
  hours: number;
  note: string;
}

const hold = (note: string): HoursRec => ({ action: null, hours: 0, note });
const rec = (action: RecruitAction, note: string): HoursRec => ({ action, hours: ACTIONS[action].hours, note });

/**
 * The cheapest action-tier that moves this recruit's race, from the stage-gated
 * ladder — or hold/drop. Dealbreaker-fails and locked commits get nothing;
 * unscouted → scout; unoffered real targets → offer; comfortable leaders hold;
 * everyone else escalates influence/pitch by intensity (priority × contestedness),
 * stepping past whatever's already active.
 */
export function nextAction(ctx: RecruitHoursCtx): HoursRec {
  const room = ctx.capRoom ?? Infinity; // hours a new action may add without busting the cap
  if (ctx.stage === "hard" || ctx.stage === "signed") return hold("locked — hours do nothing");
  if (!ctx.dealbreakerOk) return hold("dealbreaker risk — unsignable, don't spend");
  if (room <= 0) return hold("at the weekly cap — spend on other targets");
  if (!ctx.scouted && ACTIONS.scout.hours <= room) return rec("scout", "scout to reveal fit + motivations");
  if (ctx.canOffer && !ctx.hasScholarship && ctx.priority >= OFFER_PRIORITY && ACTIONS.offer.hours <= room) return rec("offer", "offer scholarship — entry + set NIL");
  if (ctx.winPct >= HOLD_WIN) return hold("maintain — hold your lead");

  // Intensity leans on program value + how contested the race is, nudged by the
  // week-over-week trend: a SLIDING race pushes a tier harder, a GAINING one eases.
  const nudge = ctx.momentum === "down" ? MOMENTUM_NUDGE : ctx.momentum === "up" ? -MOMENTUM_NUDGE : 0;
  const intensity = clamp01((ctx.priority / 100) * 0.6 + ((100 - ctx.winPct) / 100) * 0.4 + nudge);
  const pitchesOk = ctx.stage === "top5" || ctx.stage === "top3" || ctx.stage === "verbal";

  let ranked: RecruitAction[];
  if (intensity >= INTENSITY_HIGH) {
    ranked = pitchesOk && ctx.dealbreakerStrong
      ? ["hardSell", "sendTheHouse", "friendsFamily", "dm", "socialMedia"]
      : ["sendTheHouse", "friendsFamily", "dm", "socialMedia"];
  } else if (intensity >= INTENSITY_MID) {
    ranked = pitchesOk ? ["softSell", "friendsFamily", "dm", "socialMedia"] : ["friendsFamily", "dm", "socialMedia"];
  } else {
    ranked = ["dm", "socialMedia", "friendsFamily"];
  }

  // Pick the best-ranked action that isn't already running AND fits the cap room.
  const pick = ranked.find((a) => !ctx.active.includes(a) && ACTIONS[a].hours <= room);
  return pick ? rec(pick, `${pick} — priority ${ctx.priority}, ${ctx.winPct}% win`) : hold("fully engaged this week");
}
