import { describe, it, expect } from "vitest";
import { budgetEnvelope, splitRecruitNil } from "../../src/analytics/recruiting-budget.js";

describe("budgetEnvelope", () => {
  const team = {
    ProgramPointBudget: 1000,
    RemainingProgramPoints: 340,
    FacilitiesRenewalCostReserved: 120,
    NILProgramPointsSpent: 340,
    RecruitProgramPointsSpent: 200,
  };

  it("reads total + available and derives what's committed", () => {
    const e = budgetEnvelope(team);
    expect(e.total).toBe(1000);
    expect(e.available).toBe(340);
    expect(e.committed).toBe(660);
  });

  it("surfaces the committed breakdown from the save fields", () => {
    expect(budgetEnvelope(team).breakdown).toEqual({ facilityMaintenance: 120, rosterNil: 340, recruitNil: 200 });
  });

  it("never reports negative committed", () => {
    expect(budgetEnvelope({ ProgramPointBudget: 100, RemainingProgramPoints: 150 }).committed).toBe(0);
  });
});

describe("splitRecruitNil", () => {
  it("sends the whole pool to HS when there are no portal targets", () => {
    expect(splitRecruitNil(1000, { hsTotal: 10, portalTotal: 0 })).toEqual({ hsNil: 1000, portalNil: 0 });
  });

  it("sends the whole pool to the portal when there are no HS targets", () => {
    expect(splitRecruitNil(1000, { hsTotal: 0, portalTotal: 10 })).toEqual({ hsNil: 0, portalNil: 1000 });
  });

  it("weights portal slots heavier (1.5x) on an even count split", () => {
    // wHs = 10, wPortal = 10 * 1.5 = 15 → HS 400, portal 600.
    expect(splitRecruitNil(1000, { hsTotal: 10, portalTotal: 10 })).toEqual({ hsNil: 400, portalNil: 600 });
  });

  it("returns 0/0 when there is no board demand", () => {
    expect(splitRecruitNil(1000, { hsTotal: 0, portalTotal: 0 })).toEqual({ hsNil: 0, portalNil: 0 });
  });

  it("the two channels sum to the pool exactly", () => {
    const s = splitRecruitNil(777, { hsTotal: 3, portalTotal: 7 });
    expect(s.hsNil + s.portalNil).toBe(777);
  });
});
