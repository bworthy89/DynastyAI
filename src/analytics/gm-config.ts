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

// ── Recruiting-hours economy ─────────────────────────────────────────────────
// MIGRATED to recruiting-actions-config.ts, the single source of the action
// economy: per-prospect cap → PROSPECT_CAP, action hour-costs/buckets → ACTIONS,
// weekly pool → HOURS_POOL. The old winner-take-all + visit-reserve constants
// (HOURS_PER_PROSPECT_CAP, VISIT_COST, MAX_VISITS, VISIT_*_FLOOR, HOURS_EVEN_BLEND)
// were removed — the returned/sticky split + spread allocator superseded them.
