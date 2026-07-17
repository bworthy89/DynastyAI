import { describe, it, expect } from "vitest";
import { analyzeRoster } from "../../src/analytics/engine.js";

describe("analyzeRoster (golden, FSU fixture)", () => {
  const result = analyzeRoster("tests/fixtures/save-export");

  it("reports the right team + season context", () => {
    expect(result.team).toBe("Florida State");
    expect(result.season).toBe(2026);
    expect(result.rosterSize).toBe(85);
  });
  it("covers all 10 groups exactly once", () => {
    expect(result.groups.map((g) => g.group)).toEqual(["QB","RB","WR","TE","OL","DL","LB","CB","S","ST"]);
  });
  it("matches the locked snapshot (scores, statuses, recommendations)", () => {
    const summary = result.groups.map((g) => ({
      group: g.group, count: g.count, score: g.score, status: g.status,
      windows: g.windows, recommendation: g.recommendation,
    }));
    expect(summary).toMatchSnapshot();
  });
});
