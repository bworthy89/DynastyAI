import { reconcileActionCosts, type ActionObservation, type ActionReconciliation } from "./recruiting-actions.js";

// Week-to-week COST journal: the app's own record of every action the game logged
// (RecruitingActionType + HoursSpent), so it can self-verify — and eventually adopt
// — the unconfirmed scout/offer/visit costs from real play. More weeks → more
// samples → a firmer observed cost. Pure logic here (tested); disk load/save lives
// in electron/cost-journal-store.ts. Mirrors recruit-memory.ts.

export interface CostJournal {
  weeks: Record<string, ActionObservation[]>; // "season:week" → that week's observations
}

const MAX_WEEKS = 24;

/** Chronological order of a "season:week" key across the whole dynasty. */
const orderOf = (key: string): number => {
  const [y, w] = key.split(":").map(Number);
  return y * 1000 + w;
};

/**
 * Record this week's observed action costs and reconcile the ACCUMULATED history
 * against the assumed config costs. Re-recording the same week overwrites it
 * (refresh-safe — no double counting); the journal is trimmed to the most recent
 * MAX_WEEKS. Pure: season/week are passed in, never read from a clock.
 */
export function recordCostWeek(
  prior: CostJournal,
  seasonYear: number,
  week: number,
  observations: ActionObservation[],
): { journal: CostJournal; reconciliation: ActionReconciliation[] } {
  const weeks: CostJournal["weeks"] = { ...prior.weeks };
  weeks[`${seasonYear}:${week}`] = observations.map((o) => ({ type: String(o.type), hours: Math.max(0, o.hours) }));

  // Trim to the most recent MAX_WEEKS chronologically across seasons.
  const ordered = Object.keys(weeks).sort((a, b) => orderOf(a) - orderOf(b));
  for (const old of ordered.slice(0, Math.max(0, ordered.length - MAX_WEEKS))) delete weeks[old];

  const all = Object.values(weeks).flat();
  return { journal: { weeks }, reconciliation: reconcileActionCosts(all) };
}
