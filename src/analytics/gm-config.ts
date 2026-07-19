// Grounded CFB27 Dynasty economy constants (EA official mechanics). The AI GM
// recommends WHAT to prioritize using these + the save's real levels/budgets;
// it never fabricates per-upgrade point costs (EA hasn't published them).

/** Facility ladder: tier → grade ceiling → equipment slots (EA help article). */
export const FACILITY_TIERS = [
  { level: 1, name: "Basic Facility", ceiling: "F", slots: 1 },
  { level: 2, name: "Competitive Facility", ceiling: "D", slots: 2 },
  { level: 3, name: "Premier Facility", ceiling: "C", slots: 3 },
  { level: 4, name: "Elite Facility", ceiling: "B", slots: 4 },
  { level: 5, name: "National Powerhouse", ceiling: "A", slots: 5 },
] as const;

export const MAX_SUPPORT_STAFF = 5; // one slot per prestige level, capped at 5

/** Support-staff / equipment effect categories (the save's TeamUpgradeProgramStatus
 *  fields) and the roster signal that makes each valuable. */
export type EffectKey = "offseasonProgression" | "recruitingHours" | "reduceNilDemands" | "programPoints" | "reduceInjury";

export const EFFECTS: { key: EffectKey; label: string; kind: "staff" | "equipment"; blurb: string }[] = [
  { key: "offseasonProgression", label: "Offseason Progression", kind: "staff", blurb: "faster development for underclassmen" },
  { key: "recruitingHours", label: "Recruiting Hours", kind: "staff", blurb: "more weekly hours to spread across the board" },
  { key: "reduceNilDemands", label: "Reduced NIL Demands", kind: "staff", blurb: "lowers what players and prospects expect" },
  { key: "programPoints", label: "Dynasty Point Fundraising", kind: "staff", blurb: "grows next year's budget" },
  { key: "reduceInjury", label: "Injury / Wear-and-Tear Reduction", kind: "equipment", blurb: "keeps starters healthier through the season" },
];

/** Which Dynasty calendar stage each kind of decision becomes actionable. */
export type StageKey = "preseason" | "regular" | "bowl" | "offseason" | "other";

export const ACTIONABLE: Record<string, StageKey> = {
  supportStaff: "preseason",
  equipment: "preseason",
  recruitNil: "regular",
  hours: "regular",
  coordinators: "bowl",
  facilityTier: "offseason",
  transfers: "offseason",
  rosterNil: "offseason",
};

export function classifyStage(stage: string): StageKey {
  const s = stage.toLowerCase();
  if (/pre/.test(s)) return "preseason";
  if (/bowl/.test(s)) return "bowl";
  if (/off|recap|end/.test(s)) return "offseason";
  if (/reg|season|week/.test(s)) return "regular";
  return "other";
}

/** Statuses that mean a group needs help now (transfer) or later (HS recruit). */
export const IMMEDIATE_NEED = new Set(["Critical", "Thin"]);

/** A team OVR at/above this counts as "nationally strong" for the NIL phase even
 *  if unranked — so "Contender" needs a strong roster AND real national standing
 *  (a deep G5 roster reads "Ascending", not a national contender). */
export const NIL_CONTENDER_OVR = 84;

/** Every cycle you hit the portal — size the class to needs + attrition, but
 *  never below the floor (you always reload) or above the cap (roster limits). */
export const TRANSFER_FLOOR = 2;
export const TRANSFER_CAP = 5;

// ── Recruiting-hours economy (CFB27 in-game rules) ───────────────────────────
// A team's weekly hour pool is set by prestige, but you can pour at most a fixed
// number of hours into any ONE prospect per week. So the GM fills the highest-
// value targets to the cap first (winner-take-all), reserves a few off-cap
// hours for visits on the top winnable targets, and surfaces the rest as
// unspendable rather than pretending it can dump 200 hours on a single recruit.

/** Max hours one prospect can absorb in a week (70 with "Always Be Crootin'",
 *  ~85 at Tier-3 Recruiter — bump this constant if the coach carries it). */
export const HOURS_PER_PROSPECT_CAP = 50;

// ── Planned, NOT YET WIRED ──────────────────────────────────────────────────
// The constants below describe a visit-scheduling mechanic and an even/weighted
// hours blend that the current allocateHours / recommendAction do NOT consume.
// Changing them has no effect today — they are kept as the spec for that work.

/** How the hours split blends an EVEN spread with a race-weighted tilt. 0 = pure
 *  even (every contestable target gets the same), 1 = pure weighted (priority ×
 *  competitiveness × momentum). 0.5 spreads across the board but favors the
 *  winnable, gaining races — the "evenly distribute, but mind the race" balance. */
export const HOURS_EVEN_BLEND = 0.5;

/** Scheduling a visit costs this from the team pool but is OFF the per-prospect
 *  cap (a maxed recruit can still be visited). */
export const VISIT_COST = 40;

/** Cap on how many visits the plan reserves in a week (home/bye-week limited). */
export const MAX_VISITS = 3;

/** A prospect must clear these bars to be worth a reserved visit: high enough
 *  priority to be a real target, winnable enough that a visit can move him.
 *  Mirror the War Room's "high priority" / "contested" bands. */
export const VISIT_PRIORITY_FLOOR = 62;
export const VISIT_WIN_FLOOR = 35;
