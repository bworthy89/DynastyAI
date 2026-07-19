import { describe, it, expect } from "vitest";
import { analyzeNation } from "../../src/analytics/nation.js";
import type { RecordProvider } from "../../src/parser/source.js";
import type { Row } from "../../src/parser/load-table.js";

const TEAM_UID = 3359508968;

const team = (idx: number, name: string, rank: number, last: number, ovr = 80, over: Partial<Row> = {}): Row => ({
  _row: idx, _isEmpty: false, TeamIndex: idx, DisplayName: name,
  MediaPoll_CurrentRank: rank, MediaPoll_LastWeeksRank: last, TEAM_RATINGOVR: ovr, ...over,
});

function providerOf(teams: Row[]): RecordProvider {
  return { records: (uid) => (uid === TEAM_UID ? teams : []), refRecord: () => null };
}

describe("analyzeNation — the national poll", () => {
  it("returns the Top 25 sorted by rank, with movement vs last week", () => {
    const teams = [
      team(1, "Ohio State", 1, 2), // moved up 1
      team(2, "Oregon", 2, 1), // dropped 1
      team(3, "Georgia", 3, 3), // held
      team(9, "Florida State", 62, 62, 84, { UserCharacter: "1" }), // user, unranked
    ];
    const n = analyzeNation(providerOf(teams));
    expect(n.poll.map((t) => t.name)).toEqual(["Ohio State", "Oregon", "Georgia"]);
    expect(n.poll.find((t) => t.name === "Ohio State")!.movement).toBe(1); // last 2 → now 1
    expect(n.poll.find((t) => t.name === "Oregon")!.movement).toBe(-1);
    expect(n.poll.find((t) => t.name === "Georgia")!.movement).toBe(0);
  });

  it("pins the user's entry when they fall outside the Top 25", () => {
    const teams = [team(1, "Ohio State", 1, 1), team(9, "Florida State", 62, 62, 84, { UserCharacter: "1" })];
    const n = analyzeNation(providerOf(teams));
    expect(n.userRanked).toBe(false);
    expect(n.userEntry).not.toBeNull();
    expect(n.userEntry!.rank).toBe(62);
    expect(n.userEntry!.isUser).toBe(true);
  });

  it("does not pin a separate entry when the user is already in the Top 25", () => {
    const teams = [team(9, "Florida State", 4, 6, 90, { UserCharacter: "1" }), team(1, "Ohio State", 1, 1)];
    const n = analyzeNation(providerOf(teams));
    expect(n.userRanked).toBe(true);
    expect(n.userEntry).toBeNull();
    expect(n.poll.find((t) => t.isUser)?.name).toBe("Florida State");
  });

  it("treats an unranked-last-week team (rank 0) as no movement", () => {
    const n = analyzeNation(providerOf([team(1, "New Team", 20, 0)]));
    expect(n.poll[0].movement).toBe(0);
  });
});
