import { jsonFolderProvider, type RecordProvider } from "../parser/source.js";
import { findUserTeam } from "../domain/normalize-team.js";
import { formatStage } from "../domain/normalize-season.js";
import { rosterForTeam } from "../domain/normalize-player.js";
import { programResources } from "../domain/program.js";
import { groupRoster } from "./position-groups.js";
import { groupHealth } from "./health.js";
import { advanceYear } from "./projection.js";
import { recommendForGroup } from "./recommend.js";
import { computeBlueprint } from "./blueprint.js";
import type { GroupKey } from "./config.js";

const PLAYER_UID = 1612938518, TEAM_UID = 3359508968, SEASON_UID = 3123991521;
const GROUP_ORDER: GroupKey[] = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "ST"];

export type RosterAnalysis = ReturnType<typeof analyzeFromProvider>;

/** Read the exported JSON folder and analyze it. */
export function analyzeRoster(folder: string): RosterAnalysis {
  return analyzeFromProvider(jsonFolderProvider(folder));
}

/** Core analysis — source-agnostic. Works with any RecordProvider (JSON folder
 *  or a live franchise save). */
export function analyzeFromProvider(provider: RecordProvider) {
  const season = provider.records(SEASON_UID)[0];
  if (!season) throw new Error("No season record found (the SeasonInfo table is empty or absent).");
  const teamRows = provider.records(TEAM_UID);
  const team = findUserTeam(teamRows);
  const resources = programResources(teamRows);
  const roster = rosterForTeam(provider.records(PLAYER_UID), team.teamIndex);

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

  const blueprint = computeBlueprint(resources, groups, roster);

  return {
    team: team.name,
    season: Number(season.CurrentSeasonYear),
    stage: formatStage(String(season.CurrentStage)),
    week: Number(season.CurrentWeek) || 0,
    dynastyYear: Number(season.CurrentYear) || 0, // 0-based year index within this dynasty
    rosterSize: roster.length,
    groups,
    blueprint,
  };
}
