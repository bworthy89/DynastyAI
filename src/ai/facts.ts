import { GROUP_NAMES, type GroupKey, type Status } from "../analytics/config.js";
import type { RosterAnalysis } from "../analytics/engine.js";

/** The computed facts about one position group that the prose layer may reference.
 *  Every number here is calculated by the deterministic engine — the LLM only
 *  renders these into sentences and must never introduce a figure not present. */
export interface GroupFacts {
  group: GroupKey;
  name: string;
  count: number;
  topOverall: number;
  score: number;
  status: Status;
  now: Status;
  next: Status;
  plusTwo: Status;
  graduating: number;
  bestReturner: number;
  devTalentReturning: number;
}

export function buildFacts(analysis: RosterAnalysis): GroupFacts[] {
  return analysis.groups.map((g) => ({
    group: g.group,
    name: GROUP_NAMES[g.group],
    count: g.count,
    topOverall: g.topOverall,
    score: g.score,
    status: g.status,
    now: g.windows.now,
    next: g.windows.next,
    plusTwo: g.windows.plusTwo,
    graduating: g.graduating,
    bestReturner: g.bestReturner,
    devTalentReturning: g.devTalentReturning,
  }));
}

/** Every quantity we hand the prose layer, for the guardrail allowlist. */
export function factNumbers(f: GroupFacts): number[] {
  return [f.count, f.topOverall, f.score, f.graduating, f.bestReturner, f.devTalentReturning];
}
