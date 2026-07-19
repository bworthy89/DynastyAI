import { describe, it, expect } from "vitest";
import { buildNeedGrid, channelForYear } from "../../src/analytics/need-grid.js";
import type { Player } from "../../src/domain/types.js";

function mk(position: string, schoolYear: Player["schoolYear"], overall = 78, dev: Player["dev"] = "Normal"): Player {
  return { row: 0, firstName: "T", lastName: "P", position, overall, schoolYear, redshirt: "Eligible", dev };
}
const groupOf = (grid: ReturnType<typeof buildNeedGrid>, g: string) => grid.find((x) => x.group === g)!;

describe("channelForYear", () => {
  it("routes a next-season hole to the portal (immediate impact)", () => {
    expect(channelForYear(1)).toBe("portal");
  });
  it("routes holes with runway to high school (yr 2+, development)", () => {
    expect(channelForYear(2)).toBe("hs");
    expect(channelForYear(3)).toBe("hs");
    expect(channelForYear(4)).toBe("hs");
  });
  it("returns null when there is no need year", () => {
    expect(channelForYear(null)).toBeNull();
  });
});

describe("buildNeedGrid", () => {
  it("produces every group with a 4-year projection and decaying confidence", () => {
    const grid = buildNeedGrid([mk("QB", "Junior")]);
    expect(grid).toHaveLength(10);
    const qb = groupOf(grid, "QB");
    expect(qb.years.map((y) => y.year)).toEqual([1, 2, 3, 4]);
    expect(qb.years.map((y) => y.confidence)).toEqual(["firm", "firm", "soft", "speculative"]);
  });

  it("projects depth by graduation only (no incoming recruits)", () => {
    // 2 seniors gone after yr1; 1 freshman ages up then graduates in yr4.
    const grid = buildNeedGrid([mk("QB", "Senior"), mk("QB", "Senior"), mk("QB", "Freshman")]);
    const qb = groupOf(grid, "QB");
    expect(qb.years.map((y) => y.projectedDepth)).toEqual([1, 1, 1, 0]);
    // surplus/deficit is depth minus the group's target (QB target = 3).
    expect(qb.years.map((y) => y.surplusDeficit)).toEqual([-2, -2, -2, -3]);
  });

  it("routes a group that empties immediately to the portal", () => {
    const qb = groupOf(buildNeedGrid([mk("QB", "Senior")]), "QB");
    expect(qb.years[0].status).toBe("Critical"); // yr1: senior gone, no QB
    expect(qb.firstNeedYear).toBe(1);
    expect(qb.channelHint).toBe("portal");
  });

  it("routes a stocked-young group (need opens at graduation) to high school", () => {
    // A full, high-OVR freshman line: healthy yrs 1-3, empties in yr4.
    const line = Array.from({ length: 9 }, () => mk("LT", "Freshman", 85, "College_Star"));
    const ol = groupOf(buildNeedGrid(line), "OL");
    expect(ol.firstNeedYear).toBe(4);
    expect(ol.channelHint).toBe("hs");
  });

  it("marks each year's projection as conditional on no recruits", () => {
    const qb = groupOf(buildNeedGrid([mk("QB", "Senior")]), "QB");
    expect(qb.years[0].assumptions.some((a) => /no incoming recruits/i.test(a))).toBe(true);
  });
});
