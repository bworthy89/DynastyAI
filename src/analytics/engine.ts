import { buildTableIndex } from "../parser/table-resolver.js";
import { loadRecords } from "../parser/load-table.js";
import { findUserTeam } from "../domain/normalize-team.js";
import { rosterForTeam } from "../domain/normalize-player.js";
import { groupRoster } from "./position-groups.js";
import { groupHealth } from "./health.js";
import { advanceYear } from "./projection.js";
import { recommendForGroup } from "./recommend.js";
import type { GroupKey } from "./config.js";

const PLAYER_UID = 1612938518, TEAM_UID = 3359508968, SEASON_UID = 3123991521;
const GROUP_ORDER: GroupKey[] = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "ST"];

export type RosterAnalysis = ReturnType<typeof analyzeRoster>;

export function analyzeRoster(folder: string) {
  const idx = buildTableIndex(folder);
  const season = loadRecords(idx, SEASON_UID)[0];
  const team = findUserTeam(loadRecords(idx, TEAM_UID));
  const roster = rosterForTeam(loadRecords(idx, PLAYER_UID), team.teamIndex);

  const now = groupRoster(roster);
  const next = groupRoster(advanceYear(roster));
  const plusTwo = groupRoster(advanceYear(advanceYear(roster)));

  const groups = GROUP_ORDER.map((g) => {
    const h = groupHealth(g, now[g]);
    const windows = { now: h.status, next: groupHealth(g, next[g]).status, plusTwo: groupHealth(g, plusTwo[g]).status };
    const graduating = now[g].length - plusTwo[g].length;
    const bestReturner = plusTwo[g].reduce((m, p) => Math.max(m, p.overall), 0);
    const devTalentReturning = now[g].filter(
      (p) => p.schoolYear !== "Senior" && (p.dev === "College_Impact" || p.dev === "College_Star"),
    ).length;
    return { ...h, windows, players: now[g], graduating, bestReturner, devTalentReturning,
      recommendation: recommendForGroup(g, windows, { graduating, count: now[g].length, bestReturner }) };
  });

  return {
    team: team.name,
    season: Number(season.CurrentSeasonYear),
    stage: String(season.CurrentStage),
    rosterSize: roster.length,
    groups,
  };
}
