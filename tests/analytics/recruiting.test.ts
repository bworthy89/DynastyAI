import { describe, it, expect } from "vitest";
import { analyzeRecruiting } from "../../src/analytics/recruiting.js";
import type { RecordProvider } from "../../src/parser/source.js";
import type { Row } from "../../src/parser/load-table.js";
import type { GroupKey, Status } from "../../src/analytics/config.js";

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317;
const USER = 27;

// A hand-built provider: the user's board targets resolved through refRecord.
// Each target links to a Recruit → Player and (via TopSchools) rival schools.
function mockProvider(targets: Row[], refs: Record<string, Row>): RecordProvider {
  const team: Row = { _row: 0, _isEmpty: false, UserCharacter: "1", TeamIndex: USER, DisplayName: "Test", RecruitingBoard: "board" };
  const base: Record<string, Row> = { board: { _row: 0, _isEmpty: false, RecruitingHoursTotal: 700, RecruitingHoursAssigned: 0 }, ...refs };
  return {
    records: (uid) => (uid === TEAM_UID ? [team] : uid === USER_TARGET_UID ? targets : []),
    refRecord: (ref) => (typeof ref === "string" ? base[ref] ?? null : null),
  };
}

const groups = (over: Partial<Record<GroupKey, Status>> = {}) => {
  const b: Record<GroupKey, Status> = {
    QB: "Elite", RB: "Critical", WR: "Good", TE: "Good", OL: "Good",
    DL: "Good", LB: "Good", CB: "Critical", S: "Good", ST: "Good",
  };
  return (Object.entries({ ...b, ...over }) as [GroupKey, Status][]).map(([group, status]) => ({ group, status, windows: { plusTwo: status } }));
};

describe("analyzeRecruiting", () => {
  it("reads the board, resolves target → recruit → player, and computes win % from influence", () => {
    const targets: Row[] = [
      { _row: 0, _isEmpty: false, Recruit: "r1", ProspectInfluenceTotal: 70, ProspectHoursSpentCurrent: 20, ScholarshipStatus: "Offered", IsFavorite: true },
    ];
    const refs: Record<string, Row> = {
      r1: { _row: 1, _isEmpty: false, Player: "p1", TopSchoolsList: "arr1", NationalRank: 40, PositionRank: 4 },
      p1: { _row: 2, _isEmpty: false, Position: "CB", FirstName: "Marcus", LastName: "Hill", OverallRating: 80, ProspectStarRating: "FOUR_STAR", TraitDevelopment: "College_Star" },
      arr1: { _row: 3, _isEmpty: false, ProspectTargetSchool0: "rival" },
      rival: { _row: 4, _isEmpty: false, TeamId: 5, TeamInfluence: 50 },
    };
    const board = analyzeRecruiting(mockProvider(targets, refs), groups());
    expect(board.onBoard).toBe(1);
    expect(board.hoursTotal).toBe(700);
    const hill = board.recruits[0];
    expect(hill.name).toBe("Marcus Hill");
    expect(hill.stars).toBe(4);
    expect(hill.winPct).toBe(58); // 70 / (70 + 50)
    expect(hill.needStatus).toBe("Critical");
    expect(hill.hoursSpent).toBe(20);
    expect(hill.scholarship).toBe("Offered");
    expect(hill.favorite).toBe(true);
    expect(hill.influence).toEqual({ you: 70, topRival: 50, topRivalName: "" }); // rival team id 5 not in the mock team map
  });

  it("ranks a needed 4★ above a 5★ at a stocked position (need-aware, not star-ranked)", () => {
    const targets: Row[] = [
      { _row: 0, _isEmpty: false, Recruit: "cb", ProspectInfluenceTotal: 60 },
      { _row: 1, _isEmpty: false, Recruit: "qb", ProspectInfluenceTotal: 60 },
    ];
    const refs: Record<string, Row> = {
      cb: { _row: 10, _isEmpty: false, Player: "cbp", TopSchoolsList: "acb", NationalRank: 60 },
      qb: { _row: 11, _isEmpty: false, Player: "qbp", TopSchoolsList: "aqb", NationalRank: 3 },
      cbp: { _row: 12, _isEmpty: false, Position: "CB", FirstName: "Needed", LastName: "Corner", OverallRating: 78, ProspectStarRating: "FOUR_STAR", TraitDevelopment: "College_Impact" },
      qbp: { _row: 13, _isEmpty: false, Position: "QB", FirstName: "Star", LastName: "Passer", OverallRating: 88, ProspectStarRating: "FIVE_STAR", TraitDevelopment: "College_Star" },
      acb: { _row: 14, _isEmpty: false, ProspectTargetSchool0: "rc" },
      aqb: { _row: 15, _isEmpty: false, ProspectTargetSchool0: "rq" },
      rc: { _row: 16, _isEmpty: false, TeamId: 5, TeamInfluence: 40 },
      rq: { _row: 17, _isEmpty: false, TeamId: 5, TeamInfluence: 40 },
    };
    const board = analyzeRecruiting(mockProvider(targets, refs), groups()); // CB Critical, QB Elite
    expect(board.recruits[0].position).toBe("CB");
    expect(board.recruits[0].priority).toBeGreaterThan(board.recruits[1].priority);
  });

  it("returns an empty board (with the hours budget) when no targets are set", () => {
    const board = analyzeRecruiting(mockProvider([], {}), groups());
    expect(board.onBoard).toBe(0);
    expect(board.hoursTotal).toBe(700);
    expect(board.recruits).toEqual([]);
  });

  it("returns a fully empty board when the recruiting tables are absent", () => {
    const provider: RecordProvider = {
      records: (uid) => {
        if (uid === USER_TARGET_UID) throw new Error("no such table");
        return [];
      },
      refRecord: () => null,
    };
    expect(analyzeRecruiting(provider, groups())).toEqual({ onBoard: 0, hoursTotal: 0, hoursAssigned: 0, recruits: [] });
  });
});
