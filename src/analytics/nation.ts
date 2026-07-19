import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeam } from "../domain/normalize-team.js";

// Around the Nation — the national picture. Phase 1 is the media-poll Top 25
// (with week-over-week movement) plus the user's own entry pinned when it falls
// outside the 25. Stat leaders and recruiting-class ranks join once an in-season
// save carries that data (they're empty/zero preseason). Team-level fields all
// live on the already-preloaded Team record.

const TEAM_UID = 3359508968;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

export interface PollTeam {
  rank: number;
  lastRank: number; // 0 = unranked last week
  movement: number; // lastRank − rank (+ moved up, − moved down, 0 = held/new)
  name: string;
  teamIndex: number;
  ovr: number;
  isUser: boolean;
}

export interface Nation {
  poll: PollTeam[]; // media-poll Top 25, sorted by rank
  userEntry: PollTeam | null; // the user's entry, pinned only when outside the Top 25
  userRanked: boolean; // is the user in the Top 25?
}

const EMPTY: Nation = { poll: [], userEntry: null, userRanked: false };

export function analyzeNation(provider: RecordProvider): Nation {
  let teams: Row[];
  try {
    teams = provider.records(TEAM_UID);
  } catch {
    return EMPTY;
  }
  if (teams.length === 0) return EMPTY;

  let userIdx = -1;
  try {
    userIdx = findUserTeam(teams).teamIndex;
  } catch {
    // No user-controlled team (e.g. a spectator save) — still show the poll.
  }

  const toPoll = (t: Row): PollTeam => {
    const rank = num(t["MediaPoll_CurrentRank"]);
    const last = num(t["MediaPoll_LastWeeksRank"]);
    return {
      rank,
      lastRank: last,
      movement: last > 0 && rank > 0 ? last - rank : 0,
      name: str(t["DisplayName"] ?? t["LongName"]),
      teamIndex: num(t["TeamIndex"]),
      ovr: num(t["TEAM_RATINGOVR"]),
      isUser: num(t["TeamIndex"]) === userIdx,
    };
  };

  const poll = teams
    .map(toPoll)
    .filter((t) => t.rank >= 1 && t.rank <= 25)
    .sort((a, b) => a.rank - b.rank);

  const userRanked = poll.some((t) => t.isUser);
  const userRow = teams.find((t) => num(t["TeamIndex"]) === userIdx);
  const userEntry = !userRanked && userRow && num(userRow["MediaPoll_CurrentRank"]) > 0 ? toPoll(userRow) : null;

  return { poll, userEntry, userRanked };
}
