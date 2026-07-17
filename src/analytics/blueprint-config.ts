// Tunable weights for the Dynasty Blueprint value model. EA has not published
// the game's real point costs or returns, so these are heuristics — adjust here
// once real outcomes are observed. Every number the advisor shows traces back to
// one of these knobs applied to a computed roster/program signal.

/** A returning player at/above this overall is "worth retaining" (Roster NIL). */
export const RETENTION_OVR = 78;

/** No allocation line reads below this % unless its raw score is 0 — avoids a
 *  misleading 0% on a category that still has some value. */
export const MIN_LINE_PCT = 6;

/** Facilities value: a young roster with dense development traits benefits most. */
export const FACILITIES = { youthWeight: 62, devTalentWeight: 1.3 };

/** Roster NIL value: scales with the count of valuable non-senior returners. */
export const ROSTER_NIL = { perValuableReturner: 6 };

/** Recruits NIL value: scales with the number of position groups in need
 *  (thin/critical now, or projected to thin/critical within two years). */
export const RECRUITS_NIL = { perNeedGroup: 16 };

/** Staff value: a force multiplier on recruiting + NIL, minus a damper when the
 *  coordinator budgets are already heavily funded. */
export const STAFF = {
  base: 18,
  fromRecruiting: 0.45,
  fromNil: 0.25,
  coordDamperPer100: 3,
};
