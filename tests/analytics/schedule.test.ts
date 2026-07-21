import { describe, it, expect } from "vitest";
import { analyzeSchedule } from "../../src/analytics/schedule.js";
import type { RecordProvider } from "../../src/parser/source.js";
import type { Row } from "../../src/parser/load-table.js";

const TEAM_UID = 3359508968;
const SEASON_GAME = 4049338978;

const team = (idx: number, name: string, ovr: number, over: Partial<Row> = {}): Row => ({
  _row: idx, _isEmpty: false, TeamIndex: idx, DisplayName: name,
  TEAM_RATINGOVR: ovr, TEAM_RATINGOFF: ovr, TEAM_RATINGDEF: ovr,
  MediaPoll_CurrentRank: 0, TeamPrestige: 50, ...over,
});

const teams: Row[] = [
  team(27, "Florida State", 88, { UserCharacter: "1", TEAM_RATINGOFF: 90, TEAM_RATINGDEF: 86, MediaPoll_CurrentRank: 5, SeasonWinLossStreak: 3 }),
  team(1, "Alabama", 92, { MediaPoll_CurrentRank: 2 }),
  team(2, "SMU", 80),
];
const teamRef: Record<string, Row> = { t27: teams[0], t1: teams[1], t2: teams[2] };

const game = (over: Partial<Row>): Row => ({ _row: 0, _isEmpty: false, SeasonWeekType: "RegularSeason", GameStatus: "Unplayed", HomeScore: 0, AwayScore: 0, ...over });

const games: Row[] = [
  game({ SeasonWeek: 3, HomeTeam: "t1", AwayTeam: "t27", GameStatus: "Unplayed" }), // @ Alabama, upcoming
  game({ SeasonWeek: 1, HomeTeam: "t27", AwayTeam: "t2", GameStatus: "HomeWon", HomeScore: 35, AwayScore: 14 }), // vs SMU, won (FSU home)
];

const provider: RecordProvider = {
  records: (uid) => (uid === TEAM_UID ? teams : uid === SEASON_GAME ? games : []),
  refRecord: (ref) => (typeof ref === "string" ? teamRef[ref] ?? null : null),
};

describe("analyzeSchedule", () => {
  const s = analyzeSchedule(provider);

  it("identifies the user's team and its games, sorted by week", () => {
    expect(s.team).toBe("Florida State");
    expect(s.games.map((g) => g.week)).toEqual([1, 3]); // SMU then Alabama
  });

  it("reads a played game's result from the user's perspective", () => {
    const smu = s.games[0];
    expect(smu.opponent).toBe("SMU");
    expect(smu.home).toBe(true);
    expect(smu.played).toBe(true);
    expect(smu.result).toBe("W");
    expect(smu.teamScore).toBe(35);
    expect(smu.oppScore).toBe(14);
  });

  it("builds a matchup preview for an unplayed game (OVR edge vs the opponent)", () => {
    const bama = s.games[1];
    expect(bama.opponent).toBe("Alabama");
    expect(bama.home).toBe(false);
    expect(bama.played).toBe(false);
    expect(bama.result).toBe(null);
    expect(bama.preview.teamOvr).toBe(88);
    expect(bama.preview.oppOvr).toBe(92);
    expect(bama.preview.edge).toBe(-4); // 88 - 92, FSU an underdog
    expect(bama.preview.oppRank).toBe(2);
  });

  it("computes the record from played games and reads rank + streak from the team", () => {
    expect(s.record).toEqual({ wins: 1, losses: 0, ties: 0 });
    expect(s.rank).toBe(5);
    expect(s.streak).toBe(3);
  });

  it("exposes next (upcoming) and last (completed) games", () => {
    expect(s.next.map((g) => g.opponent)).toEqual(["Alabama"]);
    expect(s.last.map((g) => g.opponent)).toEqual(["SMU"]);
  });

  it("returns an empty schedule (not a throw) when no team is user-controlled", () => {
    const noUser: Row[] = [team(1, "Alabama", 92), team(2, "SMU", 80)]; // no UserCharacter anywhere
    const p: RecordProvider = {
      records: (uid) => (uid === TEAM_UID ? noUser : uid === SEASON_GAME ? games : []),
      refRecord: (ref) => (typeof ref === "string" ? teamRef[ref] ?? null : null),
    };
    const empty = analyzeSchedule(p);
    expect(empty.team).toBe("");
    expect(empty.games).toEqual([]);
  });
});
