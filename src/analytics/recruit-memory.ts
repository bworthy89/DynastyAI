// Week-to-week recruiting memory: the app's own record of each recruit's hours
// and influence per week, so the board keeps continuity across a refresh or an app
// restart (the game save only carries a single "last week" number). Pure logic here
// (tested); disk load/save lives in electron/recruit-memory-store.ts.

/** One recruit's state in a stored week. */
export interface WeekEntry {
  already: number; // hours on the recruit that week (ProspectHoursSpentCurrent)
  influence: number; // the user's influence that week
}

export interface RecruitMemory {
  weeks: Record<string, Record<string, WeekEntry>>; // "season:week" → name → entry
}

export interface RecruitDelta {
  cumulativeHours: number; // total hours invested across all remembered weeks
  influenceDelta: number; // influence change since the most recent prior week
}

const MAX_WEEKS = 24;

/** Record the current week's per-recruit state and return the updated memory plus,
 *  for each recruit, cumulative hours + week-over-week influence movement. Recording
 *  the same week again overwrites it (refresh-safe — no double counting). */
/** Chronological order of a "season:week" key across the whole dynasty. */
const orderOf = (key: string): number => {
  const [y, w] = key.split(":").map(Number);
  return y * 1000 + w;
};

export function recordWeek(
  prior: RecruitMemory,
  seasonYear: number,
  week: number,
  entries: { name: string; already: number; influence: number }[],
): { memory: RecruitMemory; byName: Record<string, RecruitDelta> } {
  const weeks: RecruitMemory["weeks"] = { ...prior.weeks };
  const key = `${seasonYear}:${week}`;
  weeks[key] = {};
  for (const e of entries) weeks[key][e.name] = { already: Math.max(0, e.already), influence: e.influence };

  // Trim to the most recent MAX_WEEKS chronologically across seasons.
  const ordered = Object.keys(weeks).sort((a, b) => orderOf(a) - orderOf(b));
  for (const old of ordered.slice(0, Math.max(0, ordered.length - MAX_WEEKS))) delete weeks[old];

  const cur = orderOf(key);
  // Only weeks within the SAME recruiting cycle (season) count toward a recruit's
  // cumulative hours + influence movement — a recurring generated name in a later
  // class must not inherit the prior class's totals.
  const thisSeason = Object.keys(weeks).filter((k) => k.startsWith(`${seasonYear}:`));
  const priorWeeks = thisSeason.filter((k) => orderOf(k) < cur).sort((a, b) => orderOf(b) - orderOf(a));
  const byName: Record<string, RecruitDelta> = {};
  for (const e of entries) {
    let cumulativeHours = 0;
    for (const k of thisSeason) cumulativeHours += weeks[k][e.name]?.already ?? 0;
    let priorInfluence = e.influence;
    for (const pk of priorWeeks) {
      const hit = weeks[pk]?.[e.name];
      if (hit) { priorInfluence = hit.influence; break; }
    }
    byName[e.name] = { cumulativeHours, influenceDelta: e.influence - priorInfluence };
  }
  return { memory: { weeks }, byName };
}
