import { PORTAL_NIL_WEIGHT } from "./recruiting-config.js";

// Money-rail helpers: the Dynasty-Points budget envelope (L2) and the HS-vs-portal
// split of the recruiting-NIL pool (L5, money side). Pure — no I/O, given a Team
// row / plain numbers. See docs/plans/2026-07-19-recruiting-engine-redesign.md §4.

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export interface BudgetEnvelope {
  total: number; // ProgramPointBudget — the headline number
  available: number; // RemainingProgramPoints — the game's post-commitment spendable pool
  committed: number; // total − available (facilities/coordinators/roster-NIL already locked)
  breakdown: { facilityMaintenance: number; rosterNil: number; recruitNil: number };
}

/**
 * Read the Dynasty-Points budget envelope off the user's Team row. The
 * blueprint/recruiting layers allocate `available` (the game's own
 * post-commitment number), never the headline `total`. The breakdown surfaces
 * the committed pieces for transparency.
 */
export function budgetEnvelope(teamRow: Record<string, unknown>): BudgetEnvelope {
  const total = num(teamRow["ProgramPointBudget"]);
  const available = num(teamRow["RemainingProgramPoints"]);
  return {
    total,
    available,
    committed: Math.max(0, total - available),
    breakdown: {
      facilityMaintenance: num(teamRow["FacilitiesRenewalCostReserved"]),
      rosterNil: num(teamRow["NILProgramPointsSpent"]),
      recruitNil: num(teamRow["RecruitProgramPointsSpent"]),
    },
  };
}

export interface ChannelDemand {
  hsTotal: number;
  portalTotal: number;
}
export interface ChannelNil {
  hsNil: number;
  portalNil: number;
}

/**
 * Split the recruiting-NIL pool across HS vs portal by board demand, weighting
 * portal slots heavier (PORTAL_NIL_WEIGHT) because transfer battles are
 * NIL-dominated. Returns integers that sum to the pool exactly (the rounding
 * remainder falls to the portal side). No demand → nothing to split.
 */
export function splitRecruitNil(pool: number, demand: ChannelDemand): ChannelNil {
  const p = Math.max(0, Math.round(pool));
  const wHs = Math.max(0, demand.hsTotal);
  const wPortal = Math.max(0, demand.portalTotal) * PORTAL_NIL_WEIGHT;
  const denom = wHs + wPortal;
  if (p === 0 || denom === 0) return { hsNil: 0, portalNil: 0 };
  const hsNil = Math.round((p * wHs) / denom);
  return { hsNil, portalNil: p - hsNil };
}
