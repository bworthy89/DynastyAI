import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeam } from "../domain/normalize-team.js";

// The season schedule for the Dynasty Hub: read SeasonGame, keep the user team's
// games, and normalize each into a played result (W/L + score) or an unplayed
// matchup preview (team-OVR edge vs the opponent). Team refs resolve to the Team
// table (already preloaded). Returns an empty schedule rather than throwing if
// the SeasonGame table isn't present.

const TEAM_UID = 3359508968;
const SEASON_GAME = 4049338978;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));
const isTrue = (v: unknown): boolean => v === true || v === "true";

/** GameStatus values that mean the game has a final result (vs unplayed /
 *  scheduled / unscheduled). Guarded against the real enum in
 *  tests/parser/schema-guard.test.ts. */
export const PLAYED_GAME_STATUSES = ["AwayWon", "HomeWon", "Tied", "StatsReported"] as const;
const PLAYED = new Set<string>(PLAYED_GAME_STATUSES);

/** True when a SeasonGame's GameStatus is a terminal result state. */
export function isGamePlayed(status: string): boolean {
  return PLAYED.has(status);
}

export interface MatchupPreview {
  teamOvr: number;
  oppOvr: number;
  teamOff: number;
  oppDef: number;
  teamDef: number;
  oppOff: number;
  oppRank: number; // opponent's media-poll rank (0 = unranked)
  oppPrestige: number;
  edge: number; // teamOvr − oppOvr (positive = favored)
}

export interface GameView {
  week: number;
  weekType: string; // RegularSeason / BowlSeason… / NationalChampionship
  home: boolean;
  opponent: string;
  opponentIndex: number;
  played: boolean;
  result: "W" | "L" | "T" | null;
  teamScore: number;
  oppScore: number;
  network: string; // "" / "TBD" until assigned
  date: string; // "M/D" or "" when unscheduled
  isGameOfWeek: boolean;
  preview: MatchupPreview;
}

export interface Schedule {
  team: string;
  teamOvr: number;
  record: { wins: number; losses: number; ties: number };
  rank: number; // user's media-poll rank
  streak: number; // SeasonWinLossStreak (+ win streak / − losing streak)
  games: GameView[]; // sorted by week type then week
  next: GameView[]; // next up-to-3 unplayed
  last: GameView[]; // last up-to-4 played (chronological)
}

const WEEK_TYPE_ORDER: Record<string, number> = {
  RegularSeason: 0,
  BowlSeason1: 1,
  BowlSeason2: 2,
  BowlSeason3: 3,
  NationalChampionship: 4,
};

interface TeamMeta {
  name: string;
  ovr: number;
  off: number;
  def: number;
  rank: number;
  prestige: number;
}

const UNKNOWN_TEAM: TeamMeta = { name: "?", ovr: 0, off: 0, def: 0, rank: 0, prestige: 0 };
const EMPTY: Schedule = { team: "", teamOvr: 0, record: { wins: 0, losses: 0, ties: 0 }, rank: 0, streak: 0, games: [], next: [], last: [] };

export function analyzeSchedule(provider: RecordProvider): Schedule {
  let teamRows: Row[];
  let gameRows: Row[];
  try {
    teamRows = provider.records(TEAM_UID);
    gameRows = provider.records(SEASON_GAME);
  } catch {
    return EMPTY;
  }
  if (teamRows.length === 0) return EMPTY;

  let userIdx: number;
  try {
    userIdx = findUserTeam(teamRows).teamIndex;
  } catch {
    return EMPTY; // spectator / no user-controlled team — degrade like nation.ts & coach.ts
  }
  const metaByIndex = new Map<number, TeamMeta>();
  for (const t of teamRows) {
    metaByIndex.set(num(t["TeamIndex"]), {
      name: str(t["DisplayName"] ?? t["LongName"]),
      ovr: num(t["TEAM_RATINGOVR"]),
      off: num(t["TEAM_RATINGOFF"]),
      def: num(t["TEAM_RATINGDEF"]),
      rank: num(t["MediaPoll_CurrentRank"]),
      prestige: num(t["TeamPrestige"]),
    });
  }
  const me = metaByIndex.get(userIdx) ?? UNKNOWN_TEAM;
  const userRow = teamRows.find((t) => num(t["TeamIndex"]) === userIdx);

  const teamIndexOf = (ref: unknown): number => {
    const row = provider.refRecord(ref);
    return row ? num(row["TeamIndex"]) : -1;
  };

  const games: GameView[] = [];
  for (const g of gameRows) {
    const home = teamIndexOf(g["HomeTeam"]);
    const away = teamIndexOf(g["AwayTeam"]);
    if (home !== userIdx && away !== userIdx) continue;

    const isHome = home === userIdx;
    const opp = metaByIndex.get(isHome ? away : home) ?? UNKNOWN_TEAM;

    const status = str(g["GameStatus"]);
    const played = isGamePlayed(status);
    const homeScore = num(g["HomeScore"]) + num(g["HomeScoreOT"]);
    const awayScore = num(g["AwayScore"]) + num(g["AwayScoreOT"]);
    const teamScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;
    const result: GameView["result"] = !played ? null : teamScore > oppScore ? "W" : teamScore < oppScore ? "L" : "T";

    const month = num(g["GameDateMonth"]);

    games.push({
      week: num(g["SeasonWeek"]),
      weekType: str(g["SeasonWeekType"]),
      home: isHome,
      opponent: opp.name,
      opponentIndex: isHome ? away : home,
      played,
      result,
      teamScore,
      oppScore,
      network: str(g["BroadcastNetwork"]),
      date: month > 0 ? `${month}/${num(g["GameDateDay"])}` : "",
      isGameOfWeek: isTrue(g["IsGameOfTheWeek"]),
      preview: {
        teamOvr: me.ovr,
        oppOvr: opp.ovr,
        teamOff: me.off,
        oppDef: opp.def,
        teamDef: me.def,
        oppOff: opp.off,
        oppRank: opp.rank,
        oppPrestige: opp.prestige,
        edge: me.ovr - opp.ovr,
      },
    });
  }

  games.sort((a, b) => (WEEK_TYPE_ORDER[a.weekType] ?? 9) - (WEEK_TYPE_ORDER[b.weekType] ?? 9) || a.week - b.week);

  const played = games.filter((g) => g.played);
  return {
    team: me.name,
    teamOvr: me.ovr,
    record: {
      wins: played.filter((g) => g.result === "W").length,
      losses: played.filter((g) => g.result === "L").length,
      ties: played.filter((g) => g.result === "T").length,
    },
    rank: num(userRow?.["MediaPoll_CurrentRank"]),
    streak: num(userRow?.["SeasonWinLossStreak"]),
    games,
    next: games.filter((g) => !g.played).slice(0, 3),
    last: played.slice(-4),
  };
}
