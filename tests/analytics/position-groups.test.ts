import { describe, it, expect } from "vitest";
import { groupRoster } from "../../src/analytics/position-groups.js";
import type { Player } from "../../src/domain/types.js";

const mk = (position: string, overall: number): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position, overall, schoolYear: "Junior", redshirt: "Eligible", dev: "Normal" });

describe("groupRoster", () => {
  it("maps fine positions into groups and partitions with no double-count", () => {
    const roster = [mk("LT", 80), mk("C", 70), mk("HB", 88), mk("MLB", 75)];
    const groups = groupRoster(roster);
    expect(groups.OL.map((p) => p.position).sort()).toEqual(["C", "LT"]);
    expect(groups.RB.length).toBe(1);
    expect(Object.values(groups).flat().length).toBe(roster.length);
  });

  it("skips a player whose position isn't mapped instead of throwing", () => {
    const roster = [mk("LS", 70), mk("QB", 85)]; // LS (long snapper) isn't a scored group
    const groups = groupRoster(roster);
    expect(groups.QB.length).toBe(1);
    expect(Object.values(groups).flat().length).toBe(1); // LS dropped, no throw
  });
});
