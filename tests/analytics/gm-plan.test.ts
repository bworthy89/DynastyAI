import { describe, it, expect } from "vitest";
import { buildGmPlan } from "../../src/analytics/gm-plan.js";
import type { RosterAnalysis } from "../../src/analytics/engine.js";
import type { RecruitingBoard } from "../../src/analytics/recruiting.js";
import type { RecordProvider } from "../../src/parser/source.js";
import type { Row } from "../../src/parser/load-table.js";

const TEAM_UID = 3359508968;

const teamRow: Row = {
  _row: 0, _isEmpty: false, UserCharacter: "1", TeamIndex: 27, DisplayName: "Florida State",
  ProgramPointBudget: 7275, RemainingProgramPoints: 4000, ProgramPointsBudgetGrade: "B", TeamPrestige: 7,
  FacilitiesLevel: 4, FacilitiesRenewalCostReserved: 750, PendingFacilityUpgrade: "None",
  NILProgramPointsSpent: 1865, RecruitProgramPointsSpent: 0,
  HeadCoach: "hc", OffensiveCoordinator: "oc", DefensiveCoordinator: "dc", SpecialTeamsCoach: "",
};
const refs: Record<string, Row> = {
  hc: { _row: 1, _isEmpty: false, Name: "M. Norvell", SpecialtyType: "Offense", DominantArchetype: "ProgramBuilder", CoachPrestigeScore: 660, ContractYearsRemaining: 6 },
  oc: { _row: 2, _isEmpty: false, Name: "T. Harris", SpecialtyType: "Offense", DominantArchetype: "MasterMotivator", CoachPrestigeScore: 195, ContractYearsRemaining: 2 },
  dc: { _row: 3, _isEmpty: false, Name: "T. White", SpecialtyType: "Defense", DominantArchetype: "Schemer", CoachPrestigeScore: 250, ContractYearsRemaining: 2 },
};

const provider: RecordProvider = {
  records: (uid) => (uid === TEAM_UID ? [teamRow] : []),
  refRecord: (ref) => (typeof ref === "string" ? refs[ref] ?? null : null),
};

const analysis = {
  team: "Florida State",
  stage: "PreSeason",
  groups: [
    { group: "RB", status: "Critical", windows: { plusTwo: "Critical" }, graduating: 3, players: [{ schoolYear: "Junior" }, { schoolYear: "Senior" }], devTalentReturning: 2 },
    { group: "QB", status: "Elite", windows: { plusTwo: "Good" }, graduating: 0, players: [{ schoolYear: "Sophomore" }], devTalentReturning: 1 },
  ],
  blueprint: {
    remaining: 4000,
    topLineKey: "facilities",
    lines: [
      { key: "facilities", label: "Facilities", pct: 40, reason: "young roster" },
      { key: "rosterNil", label: "Roster NIL", pct: 25, reason: "retain" },
      { key: "recruitsNil", label: "Recruits NIL", pct: 20, reason: "win prospects" },
      { key: "staff", label: "Staff", pct: 15, reason: "coordinators" },
    ],
  },
} as unknown as RosterAnalysis;

const board: RecruitingBoard = {
  onBoard: 2,
  hoursTotal: 700,
  hoursAssigned: 0,
  recruits: [
    { name: "Oscar Petty", position: "HB", stars: 4, overall: 82, homeState: "GA", pipeline: "", nationalRank: 30, positionRank: 3, priority: 75, winPct: 47, needStatus: "Critical", recommendation: "Go all-in", reason: "", factors: { talent: 80, need: 100, commit: 47, dev: 90 }, influence: { you: 59, topRival: 67, topRivalName: "Auburn" }, hoursSpent: 0, scholarship: "None", favorite: false },
    { name: "Shaq Blade", position: "CB", stars: 4, overall: 80, homeState: "FL", pipeline: "", nationalRank: 55, positionRank: 6, priority: 46, winPct: 50, needStatus: "Good", recommendation: "Reduce", reason: "", factors: { talent: 78, need: 60, commit: 50, dev: 80 }, influence: { you: 57, topRival: 57, topRivalName: "Kentucky" }, hoursSpent: 0, scholarship: "None", favorite: false },
  ],
};

describe("buildGmPlan", () => {
  const p = buildGmPlan(provider, analysis, board);

  it("maps facilities level to the official tier, ceiling, and slots", () => {
    expect(p.facilities.tierName).toBe("Elite Facility");
    expect(p.facilities.ceiling).toBe("B");
    expect(p.facilities.slots).toBe(4);
    expect(p.facilities.canUpgrade).toBe(true);
    expect(p.facilities.nextTier).toBe("National Powerhouse");
  });

  it("turns blueprint percentages into point amounts of the remaining budget", () => {
    const fac = p.points.lines.find((l) => l.key === "facilities");
    expect(fac?.points).toBe(1600); // 40% of 4000
  });

  it("caps support-staff slots at prestige (max 5)", () => {
    expect(p.staff.supportSlots).toBe(5); // prestige 7 → capped at 5
  });

  it("resolves coordinators and identifies the user's coach separately", () => {
    expect(p.staff.coordinators.map((c) => c.role)).toEqual(["OC", "DC"]); // empty ST slot dropped
    expect(p.staff.coachName).toBe("M. Norvell");
  });

  it("splits the class: transfers for now-holes, HS recruits for future holes", () => {
    expect(p.recruitingClass.transfers.some((s) => s.group === "Running Back")).toBe(true); // RB Critical now
    expect(p.recruitingClass.hsRecruits.some((s) => s.group === "Running Back")).toBe(true); // RB Critical +2
    expect(p.recruitingClass.transfers.some((s) => s.group === "Quarterback")).toBe(false); // QB Elite
  });

  it("distributes recruiting hours to sum to the weekly budget, top target first", () => {
    const sum = p.hours.allocations.reduce((s, a) => s + a.hours, 0);
    expect(sum).toBe(700);
    expect(p.hours.allocations[0].name).toBe("Oscar Petty"); // highest priority gets the most
    expect(p.hours.allocations[0].hours).toBeGreaterThan(p.hours.allocations[1].hours);
  });
});
