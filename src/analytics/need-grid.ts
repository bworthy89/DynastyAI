import type { Player } from "../domain/types.js";
import { GROUP_TARGETS, type GroupKey, type Status } from "./config.js";
import { groupRoster } from "./position-groups.js";
import { groupHealth } from "./health.js";
import { advanceYear } from "./projection.js";
import { PROJECTION_YEARS, PORTAL_THROUGH_YEAR, CONFIDENCE_BY_YEAR, type Confidence } from "./need-grid-config.js";

// LAYER 1 — the deterministic Need-Grid. Projects each position group forward
// PROJECTION_YEARS by REUSING the roster engine's graduation (advanceYear) and
// scoring (groupHealth), then reads off the first year each group falls short and
// routes that hole to a recruiting channel by WHEN it opens. No randomness / I/O.
// See docs/plans/2026-07-19-recruiting-engine-redesign.md §3.
//
// NOTE: advanceYear models graduation + class advancement only (no incoming
// recruits, no OVR development, no draft/portal attrition — those are later
// refinements). Over a 4-year = eligibility-clock horizon that means every group
// reaches a need by year 4; the signal is WHICH year, not whether.

const GROUP_ORDER: GroupKey[] = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "ST"];
const BELOW_ADEQUATE = new Set<Status>(["Thin", "Critical"]);

export type Channel = "portal" | "hs";

export interface NeedGridYear {
  year: number; // 1..PROJECTION_YEARS
  projectedDepth: number; // bodies in the group that year (current roster only)
  starterOvr: number; // best projected OVR in the group
  status: Status; // reused Critical..Elite band
  surplusDeficit: number; // projectedDepth − group target (negative = short)
  confidence: Confidence; // firm (yr1-2) → soft → speculative, decays with distance
  assumptions: string[]; // what the deficit is conditional on (REQUIRED, per spec)
}

export interface NeedGridGroup {
  group: GroupKey;
  years: NeedGridYear[];
  firstNeedYear: number | null; // first year the group drops below Adequate
  channelHint: Channel | null; // portal (near-term) vs HS (later); null if no need
}

/** Route a hole to a recruiting channel by the year it opens: near-term holes
 *  want immediate portal help, later holes want a HS recruit with dev runway. */
export function channelForYear(year: number | null): Channel | null {
  if (year == null) return null;
  return year <= PORTAL_THROUGH_YEAR ? "portal" : "hs";
}

function assumptionsFor(graduating: number): string[] {
  const out = ["no incoming recruits or transfers modeled"];
  if (graduating > 0) out.push(`${graduating} player${graduating > 1 ? "s" : ""} lost to graduation`);
  return out;
}

/**
 * Build the 4-year need grid for a roster. Advances the whole roster once per
 * projected year (reusing advanceYear), scores each group per year (groupHealth),
 * and derives the first shortfall year + its channel.
 */
export function buildNeedGrid(roster: Player[]): NeedGridGroup[] {
  // Rosters at each future year; index 0 = current, index y = after y graduations.
  const yearly: Player[][] = [roster];
  for (let y = 1; y <= PROJECTION_YEARS; y++) yearly.push(advanceYear(yearly[y - 1]));
  const groupedByYear = yearly.map(groupRoster);

  return GROUP_ORDER.map((group) => {
    const target = GROUP_TARGETS[group].target;
    const nowCount = groupedByYear[0][group].length;
    const years: NeedGridYear[] = [];
    for (let y = 1; y <= PROJECTION_YEARS; y++) {
      const players = groupedByYear[y][group];
      const h = groupHealth(group, players);
      years.push({
        year: y,
        projectedDepth: h.count,
        starterOvr: h.topOverall,
        status: h.status,
        surplusDeficit: h.count - target,
        confidence: CONFIDENCE_BY_YEAR[y] ?? "speculative",
        assumptions: assumptionsFor(nowCount - h.count),
      });
    }
    const firstNeedYear = years.find((yr) => BELOW_ADEQUATE.has(yr.status))?.year ?? null;
    return { group, years, firstNeedYear, channelHint: channelForYear(firstNeedYear) };
  });
}
