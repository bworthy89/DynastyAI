import { describe, it, expect } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { applyGmAdvice } from "../../src/ai/gm-advisor.js";
import { buildGmPlan } from "../../src/analytics/gm-plan.js";
import type { RosterAnalysis } from "../../src/analytics/engine.js";
import type { RecruitingBoard } from "../../src/analytics/recruiting.js";
import type { RecordProvider } from "../../src/parser/source.js";
import type { Row } from "../../src/parser/load-table.js";

const TEAM_UID = 3359508968;
const teamRow: Row = {
  _row: 0, _isEmpty: false, UserCharacter: "1", TeamIndex: 27, DisplayName: "FSU",
  ProgramPointBudget: 7275, RemainingProgramPoints: 4000, ProgramPointsBudgetGrade: "B", TeamPrestige: 7,
  FacilitiesLevel: 4, FacilitiesRenewalCostReserved: 750, PendingFacilityUpgrade: "None",
  NILProgramPointsSpent: 1865, RecruitProgramPointsSpent: 0, HeadCoach: "hc",
};
const provider: RecordProvider = {
  records: (uid) => (uid === TEAM_UID ? [teamRow] : []),
  refRecord: (r) => (r === "hc" ? { _row: 1, _isEmpty: false, Name: "M. Norvell", DominantArchetype: "ProgramBuilder", SpecialtyType: "Offense" } : null),
};
const analysis = {
  team: "FSU", stage: "PreSeason",
  groups: [{ group: "RB", status: "Critical", windows: { plusTwo: "Critical" }, graduating: 3, players: [{ schoolYear: "Junior" }], devTalentReturning: 1 }],
  blueprint: { remaining: 4000, topLineKey: "facilities", lines: [{ key: "facilities", label: "Facilities", pct: 50, reason: "x" }, { key: "staff", label: "Staff", pct: 50, reason: "y" }] },
} as unknown as RosterAnalysis;
const board: RecruitingBoard = { onBoard: 0, hoursTotal: 700, hoursAssigned: 0, recruits: [] };

const plan = buildGmPlan(provider, analysis, board);

const mockClient = (payload: unknown): Anthropic =>
  ({ messages: { create: async () => ({ content: [{ type: "text", text: JSON.stringify(payload) }] }) } }) as unknown as Anthropic;

const NUMBERLESS = {
  thesis: "Deploy your budget behind facilities and build for the future.",
  points: "Weight the split toward facilities this cycle.",
  facilities: "Hold your tier and buy injury-reduction equipment.",
  staff: "Fill your support slots in the preseason.",
  recruitingClass: "Chase transfers for holes now, recruits for later.",
  hours: "Load hours onto your top winnable targets.",
  nil: "Save NIL overpays for must-win prospects.",
};

describe("applyGmAdvice", () => {
  it("keeps deterministic prose with no client", async () => {
    const out = await applyGmAdvice(plan, analysis);
    expect(out.usingLlm).toBe(false);
    expect(out.plan.verdict.thesis).toBe(plan.verdict.thesis);
  });

  it("overlays Claude's reasoning when valid", async () => {
    const out = await applyGmAdvice(plan, analysis, mockClient(NUMBERLESS));
    expect(out.usingLlm).toBe(true);
    expect(out.plan.verdict.thesis).toBe(NUMBERLESS.thesis);
    expect(out.plan.facilities.prose).toBe(NUMBERLESS.facilities);
  });

  it("rejects a section that invents a number, keeping the rest", async () => {
    const out = await applyGmAdvice(plan, analysis, mockClient({ ...NUMBERLESS, facilities: "Upgrade the weight room for 999 points." }));
    expect(out.usingLlm).toBe(true); // other sections overlaid
    expect(out.plan.facilities.prose).not.toContain("999"); // invented-number section fell back
    expect(out.plan.verdict.thesis).toBe(NUMBERLESS.thesis);
  });

  it("falls back cleanly when the API call throws", async () => {
    const boom = { messages: { create: async () => { throw new Error("no net"); } } } as unknown as Anthropic;
    const out = await applyGmAdvice(plan, analysis, boom);
    expect(out.usingLlm).toBe(false);
  });
});
