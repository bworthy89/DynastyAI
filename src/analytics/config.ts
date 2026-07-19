export type GroupKey = "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "CB" | "S" | "ST";

export const GROUP_NAMES: Record<GroupKey, string> = {
  QB: "Quarterback", RB: "Running Back", WR: "Wide Receiver", TE: "Tight End",
  OL: "Offensive Line", DL: "Defensive Line", LB: "Linebacker", CB: "Cornerback",
  S: "Safety", ST: "Special Teams",
};

export const POSITION_TO_GROUP: Record<string, GroupKey> = {
  QB: "QB", HB: "RB", FB: "RB", WR: "WR", TE: "TE",
  LT: "OL", LG: "OL", C: "OL", RG: "OL", RT: "OL",
  LE: "DL", RE: "DL", DT: "DL",
  LOLB: "LB", ROLB: "LB", MLB: "LB", LB: "LB",
  CB: "CB", SS: "S", FS: "S", K: "ST", P: "ST",
};

// starters = players who see meaningful field time; target = healthy roster count
export const GROUP_TARGETS: Record<GroupKey, { starters: number; target: number }> = {
  QB: { starters: 1, target: 3 }, RB: { starters: 2, target: 4 },
  WR: { starters: 3, target: 7 }, TE: { starters: 2, target: 4 },
  OL: { starters: 5, target: 9 }, DL: { starters: 4, target: 8 },
  LB: { starters: 3, target: 7 }, CB: { starters: 2, target: 6 },
  S:  { starters: 2, target: 5 }, ST: { starters: 2, target: 3 },
};

export const WEIGHTS = { starterQuality: 0.35, depth: 0.30, backupQuality: 0.20, future: 0.15 };

export const STATUS_BANDS = [
  { min: 80, status: "Elite" }, { min: 65, status: "Good" },
  { min: 50, status: "Adequate" }, { min: 35, status: "Thin" }, { min: 0, status: "Critical" },
] as const;
export type Status = typeof STATUS_BANDS[number]["status"];

/** OVR -> 0..100 quality. 65->0, 90->100, clamped.
 *  Steep by design: an 80 (average starter) is 60, not elite; only 90+ maxes out.
 *  This is what makes group scores discriminate rather than clustering at Elite. */
export const qualityFromOvr = (ovr: number) =>
  Number.isFinite(ovr) ? Math.max(0, Math.min(100, (ovr - 65) * 4)) : 0; // NaN/Inf → 0, not propagated

/** OVR at/above which a player counts as real depth rather than walk-on filler.
 *  Depth adequacy counts only players at this level or better. */
export const REPLACEMENT_OVR = 68;
