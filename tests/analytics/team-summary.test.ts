import { describe, it, expect } from "vitest";
import { buildTeamSummary } from "../../src/analytics/team-summary.js";
import type { RosterAnalysis } from "../../src/analytics/engine.js";
import type { RecruitingBoard } from "../../src/analytics/recruiting.js";
import type { Status } from "../../src/analytics/config.js";

const grp = (group: string, score: number, status: Status, plusTwo: Status = status) => ({
  group,
  score,
  status,
  windows: { now: status, next: status, plusTwo },
});

const analysisOf = (): RosterAnalysis =>
  ({
    groups: [
      grp("QB", 55, "Adequate"), grp("RB", 70, "Good"), grp("WR", 68, "Good"), grp("TE", 52, "Adequate"), grp("OL", 40, "Thin"),
      grp("DL", 66, "Good"), grp("LB", 38, "Thin"), grp("CB", 67, "Good"), grp("S", 70, "Good"), grp("ST", 55, "Adequate"),
    ],
  } as unknown as RosterAnalysis);

const boardOf = (positions: string[]): RecruitingBoard =>
  ({ recruits: positions.map((position) => ({ position })) } as unknown as RecruitingBoard);

describe("buildTeamSummary — unit rollups + class pulse", () => {
  it("rolls Offense up from its position groups (avg score → status) and flags the neediest", () => {
    const s = buildTeamSummary(analysisOf(), boardOf([]));
    const off = s.units.find((u) => u.key === "offense")!;
    expect(off.score).toBe(57); // (55+70+68+52+40)/5
    expect(off.status).toBe("Adequate"); // 57 → Adequate band
    expect(off.neediest).toEqual({ group: "Offensive Line", status: "Thin" }); // OL is the weakest
  });

  it("rolls Defense and Special Teams up too", () => {
    const s = buildTeamSummary(analysisOf(), boardOf([]));
    expect(s.units.find((u) => u.key === "defense")!.neediest).toEqual({ group: "Linebacker", status: "Thin" });
    const st = s.units.find((u) => u.key === "specialTeams")!;
    expect(st.score).toBe(55);
    expect(st.status).toBe("Adequate");
  });

  it("Class Pulse reads healthy when the board covers the roster's needs", () => {
    // OL and LB are the Thin need groups; LT→OL and MLB→LB cover both.
    const s = buildTeamSummary(analysisOf(), boardOf(["LT", "MLB"]));
    expect(s.classPulse.needsTotal).toBe(2);
    expect(s.classPulse.needsCovered).toBe(2);
    expect(s.classPulse.status).toBe("Good");
  });

  it("Class Pulse drops when needs go uncovered on the board", () => {
    const s = buildTeamSummary(analysisOf(), boardOf([])); // neither need covered
    expect(s.classPulse.needsCovered).toBe(0);
    expect(s.classPulse.status).toBe("Critical");
  });
});
