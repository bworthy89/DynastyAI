import { describe, it, expect } from "vitest";
import { analyzeRecruiting } from "../../src/analytics/recruiting.js";
import type { RecordProvider } from "../../src/parser/source.js";
import type { Row } from "../../src/parser/load-table.js";
import type { GroupKey, Status } from "../../src/analytics/config.js";

const TEAM_UID = 3359508968;
const RECRUIT_UID = 1873209313;
const USER = 27;

// A hand-built provider: a small recruit graph resolved through refRecord.
function mockProvider(recruits: Row[], refs: Record<string, Row>): RecordProvider {
  return {
    records: (uid) => {
      if (uid === TEAM_UID) return [{ _row: 0, _isEmpty: false, UserCharacter: "1", TeamIndex: USER, DisplayName: "Test" }];
      if (uid === RECRUIT_UID) return recruits;
      return [];
    },
    refRecord: (ref) => (typeof ref === "string" ? refs[ref] ?? null : null),
  };
}

const groups = (over: Partial<Record<GroupKey, Status>> = {}) => {
  const base: Record<GroupKey, Status> = {
    QB: "Elite", RB: "Critical", WR: "Good", TE: "Good", OL: "Good",
    DL: "Good", LB: "Good", CB: "Critical", S: "Good", ST: "Good",
  };
  return (Object.entries({ ...base, ...over }) as [GroupKey, Status][]).map(([group, status]) => ({
    group,
    status,
    windows: { plusTwo: status },
  }));
};

describe("analyzeRecruiting", () => {
  it("resolves the recruit → player → top-school graph and computes win % from influence", () => {
    const recruits: Row[] = [{ _row: 0, _isEmpty: false, Player: "p1", TopSchoolsList: "arr1", NationalRank: 40, PositionRank: 4 }];
    const refs: Record<string, Row> = {
      p1: { _row: 1, _isEmpty: false, Position: "CB", FirstName: "Marcus", LastName: "Hill", OverallRating: 80, ProspectStarRating: "FOUR_STAR", TraitDevelopment: "College_Star", PLYR_HOME_STATE: "GA", HomePipeline: "Georgia" },
      arr1: { _row: 2, _isEmpty: false, ProspectTargetSchool0: "s1", ProspectTargetSchool1: "s2" },
      s1: { _row: 3, _isEmpty: false, TeamId: USER, TeamInfluence: 70 },
      s2: { _row: 4, _isEmpty: false, TeamId: 5, TeamInfluence: 50 },
    };
    const board = analyzeRecruiting(mockProvider(recruits, refs), groups());
    expect(board.totalOnRadar).toBe(1);
    const hill = board.recruits[0];
    expect(hill.name).toBe("Marcus Hill");
    expect(hill.stars).toBe(4);
    expect(hill.winPct).toBe(58); // 70 / (70+50)
    expect(hill.needStatus).toBe("Critical");
    expect(hill.priority).toBeGreaterThan(60);
    expect(hill.influence).toEqual({ you: 70, topRival: 50 });
  });

  it("ranks a needed 4★ above a 5★ at a stocked position (need-aware, not star-ranked)", () => {
    const recruits: Row[] = [
      { _row: 0, _isEmpty: false, Player: "cb", TopSchoolsList: "acb", NationalRank: 60, PositionRank: 6 },
      { _row: 1, _isEmpty: false, Player: "qb", TopSchoolsList: "aqb", NationalRank: 3, PositionRank: 1 },
    ];
    const refs: Record<string, Row> = {
      cb: { _row: 10, _isEmpty: false, Position: "CB", FirstName: "Needed", LastName: "Corner", OverallRating: 78, ProspectStarRating: "FOUR_STAR", TraitDevelopment: "College_Impact" },
      qb: { _row: 11, _isEmpty: false, Position: "QB", FirstName: "Star", LastName: "Passer", OverallRating: 88, ProspectStarRating: "FIVE_STAR", TraitDevelopment: "College_Star" },
      acb: { _row: 12, _isEmpty: false, ProspectTargetSchool0: "cbs" },
      aqb: { _row: 13, _isEmpty: false, ProspectTargetSchool0: "qbs" },
      cbs: { _row: 14, _isEmpty: false, TeamId: USER, TeamInfluence: 60 },
      qbs: { _row: 15, _isEmpty: false, TeamId: USER, TeamInfluence: 60 },
    };
    // CB is Critical need, QB is Elite (stocked).
    const board = analyzeRecruiting(mockProvider(recruits, refs), groups());
    expect(board.recruits[0].position).toBe("CB");
    expect(board.recruits[0].priority).toBeGreaterThan(board.recruits[1].priority);
  });

  it("excludes prospects the user is not a top-school for", () => {
    const recruits: Row[] = [{ _row: 0, _isEmpty: false, Player: "p1", TopSchoolsList: "arr1", NationalRank: 40 }];
    const refs: Record<string, Row> = {
      p1: { _row: 1, _isEmpty: false, Position: "WR", FirstName: "Not", LastName: "Mine", OverallRating: 80, ProspectStarRating: "FOUR_STAR" },
      arr1: { _row: 2, _isEmpty: false, ProspectTargetSchool0: "s1" },
      s1: { _row: 3, _isEmpty: false, TeamId: 99, TeamInfluence: 80 }, // a rival only
    };
    const board = analyzeRecruiting(mockProvider(recruits, refs), groups());
    expect(board.totalOnRadar).toBe(0);
  });

  it("returns an empty board when the recruit tables are absent", () => {
    const empty: RecordProvider = {
      records: (uid) => (uid === TEAM_UID ? [{ _row: 0, _isEmpty: false, UserCharacter: "1", TeamIndex: USER }] : []),
      refRecord: () => null,
    };
    expect(analyzeRecruiting(empty, groups())).toEqual({ totalOnRadar: 0, recruits: [] });
  });
});
