import { describe, it, expect } from "vitest";
import { recommendForGroup } from "../../src/analytics/recommend.js";

describe("recommendForGroup", () => {
  it("recommends signing when future status is worse than current", () => {
    const rec = recommendForGroup("OL", { now: "Adequate", next: "Thin", plusTwo: "Critical" }, { graduating: 4, count: 9, bestReturner: 76 });
    expect(rec).toMatch(/OL/);
    expect(rec).toMatch(/2|two/i); // suggests a count to sign
  });
  it("says healthy when all three windows are Good or better", () => {
    const rec = recommendForGroup("WR", { now: "Good", next: "Good", plusTwo: "Good" }, { graduating: 1, count: 8, bestReturner: 88 });
    expect(rec).toMatch(/healthy|no action|stable/i);
  });
});
