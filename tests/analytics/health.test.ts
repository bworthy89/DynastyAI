import { describe, it, expect } from "vitest";
import { groupHealth } from "../../src/analytics/health.js";
import type { Player } from "../../src/domain/types.js";

const mk = (overall: number, sy: Player["schoolYear"] = "Junior"): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "CB", overall, schoolYear: sy, redshirt: "Eligible", dev: "Normal" });

describe("groupHealth", () => {
  it("returns a 0-100 score, sub-scores, and a status band", () => {
    const h = groupHealth("CB", [mk(85), mk(80), mk(78), mk(72), mk(70), mk(68)]);
    expect(h.score).toBeGreaterThanOrEqual(0);
    expect(h.score).toBeLessThanOrEqual(100);
    expect(h.subscores).toHaveProperty("starterQuality");
    expect(["Elite", "Good", "Adequate", "Thin", "Critical"]).toContain(h.status);
  });
  it("forces Critical when count is below the starter requirement, regardless of quality", () => {
    const h = groupHealth("OL", [mk(99), mk(99)]); // 2 elite linemen, needs 5 starters
    expect(h.status).toBe("Critical");
  });
});
