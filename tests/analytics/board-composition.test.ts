import { describe, it, expect } from "vitest";
import { buildBoardPlan } from "../../src/analytics/board-composition.js";
import type { Player } from "../../src/domain/types.js";

function mk(position: string, schoolYear: Player["schoolYear"], overall = 78): Player {
  return { row: 0, firstName: "T", lastName: "P", position, overall, schoolYear, redshirt: "Eligible", dev: "Normal" };
}
const slot = (plan: ReturnType<typeof buildBoardPlan>, g: string) => plan.slots.find((s) => s.group === g);

describe("buildBoardPlan", () => {
  it("sizes the class from open roster spots (85 - returners)", () => {
    // 3 seniors graduate, 2 juniors return.
    const plan = buildBoardPlan([mk("QB", "Senior"), mk("WR", "Senior"), mk("DL", "Senior"), mk("CB", "Junior"), mk("S", "Junior")]);
    expect(plan.returners).toBe(2);
    expect(plan.openSpots).toBe(83);
  });

  it("routes each group's targets by the Need-Grid channel (portal vs HS)", () => {
    const roster = [mk("QB", "Senior"), ...Array.from({ length: 9 }, () => mk("LT", "Freshman", 85))];
    const plan = buildBoardPlan(roster);
    expect(slot(plan, "QB")?.channel).toBe("portal"); // empties now → immediate
    expect(slot(plan, "QB")?.needYear).toBe(1);
    expect(slot(plan, "OL")?.channel).toBe("hs"); // stocked young, need opens yr4 → develop
    expect(slot(plan, "OL")?.needYear).toBe(4);
  });

  it("clamps a single group's count to MAX_TARGETS_PER_GROUP", () => {
    // DL is empty (target 8) → raw shortfall 8, clamped to 5.
    const plan = buildBoardPlan([mk("QB", "Senior")]);
    expect(slot(plan, "DL")?.count).toBe(5);
  });

  it("caps the whole board at 35, trimming lowest-priority targets", () => {
    const plan = buildBoardPlan([]); // empty roster: every group wants its max
    expect(plan.boardTotal).toBe(35);
    expect(plan.slots.reduce((s, x) => s + x.count, 0)).toBe(35);
  });

  it("splits the board total into HS and portal channels", () => {
    const plan = buildBoardPlan([mk("QB", "Senior"), ...Array.from({ length: 9 }, () => mk("LT", "Freshman", 85))]);
    expect(plan.hsTotal + plan.portalTotal).toBe(plan.boardTotal);
    expect(plan.hsTotal).toBeGreaterThan(0); // the OL line routes to HS
  });
});
