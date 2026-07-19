import { describe, it, expect } from "vitest";
import { computeBlueprint, type LineKey } from "../../src/analytics/blueprint.js";
import { analyzeRoster } from "../../src/analytics/engine.js";
import type { ProgramResources } from "../../src/domain/program.js";
import type { Player } from "../../src/domain/types.js";
import type { Status } from "../../src/analytics/config.js";

const resources = (over: Partial<ProgramResources> = {}): ProgramResources => ({
  budget: 7000,
  remaining: 4000,
  rollover: 0,
  spent: { staff: 500, facilities: 0, recruitsNil: 0, rosterNil: 1500 },
  income: { programTraditions: 2000, brandExposure: 2000, conferencePrestige: 1500, stadiumAtmosphere: 1500 },
  coordinatorBudgets: { headCoach: 100, oc: 50, dc: 50 },
  ...over,
});

const grp = (status: Status, plusTwo: Status, dev = 0) => ({ status, windows: { plusTwo }, devTalentReturning: dev });

const player = (overall: number, schoolYear: Player["schoolYear"], dev: Player["dev"] = "Normal"): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "WR", overall, schoolYear, redshirt: "Eligible", dev });

describe("computeBlueprint", () => {
  it("returns a whole-% split that sums to 100 across the 4 lines", () => {
    const b = computeBlueprint(resources(), [grp("Good", "Good", 2)], [player(80, "Junior")]);
    expect(b.lines).toHaveLength(4);
    expect(b.lines.reduce((s, l) => s + l.pct, 0)).toBe(100);
    expect(b.budget).toBe(7000);
    expect(b.remaining).toBe(4000);
    expect(b.spent).toBe(3000);
  });

  it("allocates exact point amounts per line that sum to the remaining budget", () => {
    const b = computeBlueprint(resources({ remaining: 4095 }), [grp("Good", "Good", 2)], [player(80, "Junior")]);
    expect(b.lines.reduce((s, l) => s + l.points, 0)).toBe(4095); // exact — no drift
    expect(b.lines.every((l) => l.points >= 0)).toBe(true);
    // Each line's points are within rounding of its share of the budget.
    for (const l of b.lines) expect(Math.abs(l.points - (l.pct / 100) * 4095)).toBeLessThan(1.5);
    // Highest-pct line gets the most points.
    expect(b.lines[0].points).toBe(Math.max(...b.lines.map((l) => l.points)));
  });

  it("gives a concrete allocation call naming the amounts", () => {
    const b = computeBlueprint(resources({ remaining: 4000 }), [grp("Good", "Good", 2)], [player(80, "Junior")]);
    const topPoints = b.lines[0].points.toLocaleString();
    expect(b.allocationCall).toContain(topPoints);
  });

  it("leans Facilities for a young, development-rich roster", () => {
    const roster = Array.from({ length: 20 }, () => player(75, "Freshman", "College_Star"));
    const groups = [grp("Good", "Good", 8), grp("Good", "Good", 8)];
    const b = computeBlueprint(resources(), groups, roster);
    expect(b.topLineKey).toBe<LineKey>("facilities");
  });

  it("leans Recruits NIL when many groups project thin", () => {
    const roster = [player(85, "Senior"), player(85, "Senior")]; // old, no dev, few returners
    const groups = Array.from({ length: 8 }, () => grp("Thin", "Critical", 0));
    const b = computeBlueprint(resources(), groups, roster);
    expect(b.topLineKey).toBe<LineKey>("recruitsNil");
  });

  it("damps Staff when coordinator budgets are already heavy", () => {
    const groups = [grp("Thin", "Critical", 0)];
    const light = computeBlueprint(resources({ coordinatorBudgets: { headCoach: 0, oc: 0, dc: 0 } }), groups, [player(80, "Junior")]);
    const heavy = computeBlueprint(resources({ coordinatorBudgets: { headCoach: 800, oc: 400, dc: 400 } }), groups, [player(80, "Junior")]);
    const staffScore = (b: ReturnType<typeof computeBlueprint>) => b.lines.find((l) => l.key === "staff")!.score;
    expect(staffScore(light)).toBeGreaterThan(staffScore(heavy));
  });
});

describe("blueprint (FSU fixture)", () => {
  const b = analyzeRoster("tests/fixtures/save-export").blueprint;

  it("reads the real budget economy off the Team record", () => {
    expect(b.budget).toBe(7275);
    expect(b.remaining).toBe(4095);
    expect(b.spent).toBe(3180);
  });

  it("recommends a valid split with Facilities as the marginal-gain callout", () => {
    expect(b.lines.reduce((s, l) => s + l.pct, 0)).toBe(100);
    expect(new Set(b.lines.map((l) => l.key))).toEqual(new Set(["facilities", "rosterNil", "recruitsNil", "staff"]));
    expect(b.topLineKey).toBe<LineKey>("facilities");
  });
});
