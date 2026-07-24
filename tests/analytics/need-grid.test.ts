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

describe("buildNeedGrid — attrition risk (§3)", () => {
  it("flags a high-OVR junior as an NFL early-declare (draft) risk", () => {
    const qb = groupOf(buildNeedGrid([mk("QB", "Junior", 90)]), "QB");
    expect(qb.atRisk).toHaveLength(1);
    expect(qb.atRisk[0]).toMatchObject({ kind: "draft", leaveRisk: "high", suggestedChannel: "portal", yearsOut: 1 });
  });

  it("does not flag a modest junior, and never flags a senior for draft (graduation already models it)", () => {
    expect(groupOf(buildNeedGrid([mk("QB", "Junior", 78)]), "QB").atRisk).toHaveLength(0);
    expect(groupOf(buildNeedGrid([mk("QB", "Senior", 95)]), "QB").atRisk).toHaveLength(0);
  });

  it("flags a usable player buried below the group's rotation as a portal (playing-time) risk", () => {
    // QB target = 3; four sophomores → the 4th is one slot past the rotation.
    const grid = buildNeedGrid([mk("QB", "Sophomore", 85), mk("QB", "Sophomore", 84), mk("QB", "Sophomore", 83), mk("QB", "Sophomore", 82)]);
    const risks = groupOf(grid, "QB").atRisk;
    expect(risks).toHaveLength(1);
    expect(risks[0]).toMatchObject({ kind: "portal", leaveRisk: "med", suggestedChannel: "portal" });
  });

  it("escalates a deeply buried player to high portal risk", () => {
    const roster = Array.from({ length: 6 }, (_, i) => mk("QB", "Sophomore", 85 - i));
    const risks = groupOf(buildNeedGrid(roster), "QB").atRisk;
    expect(risks.some((r) => r.kind === "portal" && r.leaveRisk === "high")).toBe(true);
  });

  it("ignores buried players below the keep-worth OVR floor", () => {
    const grid = buildNeedGrid([mk("QB", "Sophomore", 85), mk("QB", "Sophomore", 84), mk("QB", "Sophomore", 83), mk("QB", "Sophomore", 60)]);
    expect(groupOf(grid, "QB").atRisk).toHaveLength(0);
  });

  it("notes elevated attrition risk in the projection's assumptions", () => {
    const qb = groupOf(buildNeedGrid([mk("QB", "Junior", 90)]), "QB");
    expect(qb.years.every((y) => y.assumptions.some((a) => /draft\/portal risk/i.test(a)))).toBe(true);
  });

  it("routes a below-draft-grade junior who is buried to portal (playing-time) risk", () => {
    // 80 OVR junior sits below the draft band (84) but past the QB rotation → portal, not draft.
    const roster = [mk("QB", "Sophomore", 85), mk("QB", "Sophomore", 84), mk("QB", "Sophomore", 83), { ...mk("QB", "Junior", 80), row: 9 }];
    const risks = groupOf(buildNeedGrid(roster), "QB").atRisk;
    expect(risks).toHaveLength(1);
    expect(risks[0]).toMatchObject({ kind: "portal", leaveRisk: "med", playerId: 9 });
  });

  it("lets draft risk dominate portal for a buried draft-eligible junior, deterministically by row on ties", () => {
    const roster = [1, 2, 3, 4].map((row) => ({ ...mk("QB", "Junior", 90), row }));
    const risks = groupOf(buildNeedGrid(roster), "QB").atRisk;
    expect(risks).toHaveLength(4); // the 4th, though buried, is draft (not portal) — draft dominates
    expect(risks.every((r) => r.kind === "draft" && r.leaveRisk === "high")).toBe(true);
    expect(risks.map((r) => r.playerId)).toEqual([1, 2, 3, 4]); // OVR ties break by row asc → stable
  });

  it("is deterministic and empty when nothing is at risk", () => {
    const a = buildNeedGrid([mk("WR", "Freshman", 70)]);
    const b = buildNeedGrid([mk("WR", "Freshman", 70)]);
    expect(a).toEqual(b);
    expect(groupOf(a, "WR").atRisk).toHaveLength(0);
  });
});
