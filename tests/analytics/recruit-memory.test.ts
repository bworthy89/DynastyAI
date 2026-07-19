import { describe, it, expect } from "vitest";
import { recordWeek, type RecruitMemory } from "../../src/analytics/recruit-memory.js";

const empty: RecruitMemory = { weeks: {} };

describe("recordWeek — week-to-week recruiting memory", () => {
  it("records the first week with no prior movement", () => {
    const { memory, byName } = recordWeek(empty, 0, 1, [{ name: "A", already: 5, influence: 30 }]);
    expect(byName.A.cumulativeHours).toBe(5);
    expect(byName.A.influenceDelta).toBe(0); // nothing prior to compare
    expect(memory.weeks["0:1"].A).toEqual({ already: 5, influence: 30 });
  });

  it("banks hours across weeks and reports week-over-week influence movement", () => {
    const w1 = recordWeek(empty, 0, 1, [{ name: "A", already: 5, influence: 30 }]).memory;
    const { byName } = recordWeek(w1, 0, 2, [{ name: "A", already: 3, influence: 40 }]);
    expect(byName.A.cumulativeHours).toBe(8); // 5 + 3 across weeks
    expect(byName.A.influenceDelta).toBe(10); // 40 − 30
  });

  it("is refresh-safe: re-recording the SAME week overwrites, never double-counts", () => {
    const w1 = recordWeek(empty, 0, 1, [{ name: "A", already: 5, influence: 30 }]).memory;
    const w2a = recordWeek(w1, 0, 2, [{ name: "A", already: 3, influence: 40 }]).memory;
    const { byName } = recordWeek(w2a, 0, 2, [{ name: "A", already: 4, influence: 42 }]); // same week refresh
    expect(byName.A.cumulativeHours).toBe(9); // 5 (wk1) + 4 (wk2 overwritten), NOT 5+3+4
    expect(byName.A.influenceDelta).toBe(12); // 42 − wk1's 30 (most recent prior week)
  });

  it("keeps history bounded", () => {
    let mem = empty;
    for (let w = 1; w <= 40; w++) mem = recordWeek(mem, 0, w, [{ name: "A", already: 1, influence: w }]).memory;
    expect(Object.keys(mem.weeks).length).toBeLessThanOrEqual(24);
  });

  it("scopes cumulative hours to the recruiting cycle — a recurring name doesn't inherit last season's totals", () => {
    const y0 = recordWeek(empty, 0, 15, [{ name: "A", already: 9, influence: 50 }]).memory;
    const { byName } = recordWeek(y0, 1, 1, [{ name: "A", already: 2, influence: 20 }]);
    expect(byName.A.cumulativeHours).toBe(2); // only THIS season's 2 hours, not 9 + 2
    expect(byName.A.influenceDelta).toBe(0); // no prior week within the new season
  });
});
