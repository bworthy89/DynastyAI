import { describe, it, expect } from "vitest";
import { advanceYear } from "../../src/analytics/projection.js";
import type { Player } from "../../src/domain/types.js";

const mk = (sy: Player["schoolYear"]): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "WR", overall: 80, schoolYear: sy, redshirt: "Eligible", dev: "Normal" });

describe("advanceYear", () => {
  it("graduates seniors and advances everyone else one class", () => {
    const next = advanceYear([mk("Senior"), mk("Junior"), mk("Sophomore"), mk("Freshman")]);
    expect(next.map((p) => p.schoolYear).sort()).toEqual(["Junior", "Senior", "Sophomore"]);
  });
});
