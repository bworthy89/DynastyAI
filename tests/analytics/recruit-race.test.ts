import { describe, it, expect } from "vitest";
import { schoolRank, momentumOf } from "../../src/analytics/recruiting.js";

describe("schoolRank — the user's standing among a prospect's interested schools", () => {
  it("leads the list when no rival outranks the user", () => {
    expect(schoolRank(120, [30, 28, 26])).toEqual({ rank: 1, size: 4 });
  });

  it("counts how many rivals sit ahead of the user", () => {
    // rivals 50 and 46 are ahead of you=45; 20 is behind → rank 3 of 4.
    expect(schoolRank(45, [50, 46, 20])).toEqual({ rank: 3, size: 4 });
  });

  it("places the user last when behind every listed school (not in their top group)", () => {
    expect(schoolRank(0, [40, 35, 30, 28])).toEqual({ rank: 5, size: 5 });
  });

  it("handles an empty rival list as a solo lead", () => {
    expect(schoolRank(10, [])).toEqual({ rank: 1, size: 1 });
  });
});

describe("momentumOf — week-over-week influence trend", () => {
  it("reads a gain as up, a loss as down, no change as flat", () => {
    expect(momentumOf(31, 26)).toBe("up");
    expect(momentumOf(20, 27)).toBe("down");
    expect(momentumOf(30, 30)).toBe("flat");
  });
});
