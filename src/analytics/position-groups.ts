import type { Player } from "../domain/types.js";
import { POSITION_TO_GROUP, type GroupKey } from "./config.js";

export type GroupedRoster = Record<GroupKey, Player[]>;

export function groupRoster(roster: Player[]): GroupedRoster {
  const groups = { QB: [], RB: [], WR: [], TE: [], OL: [], DL: [], LB: [], CB: [], S: [], ST: [] } as GroupedRoster;
  for (const p of roster) {
    const g = POSITION_TO_GROUP[p.position];
    if (!g) continue; // unmapped position (e.g. LS) isn't a scored group — skip, don't sink the whole analysis
    groups[g].push(p);
  }
  return groups;
}
