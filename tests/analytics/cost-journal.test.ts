import { describe, it, expect } from "vitest";
import { recordCostWeek, type CostJournal } from "../../src/analytics/cost-journal.js";

const empty: CostJournal = { weeks: {} };

describe("recordCostWeek", () => {
  it("reconciles observed HoursSpent against the assumed config cost", () => {
    const { reconciliation } = recordCostWeek(empty, 2027, 2, [
      { type: "SCOUTING", hours: 10 },
      { type: "VisitRecruitsSchool", hours: 15 }, // config assumes visit = 10
    ]);
    const scout = reconciliation.find((r) => r.action === "scout")!;
    const visit = reconciliation.find((r) => r.action === "visit")!;
    expect(scout.observed).toBe(10);
    expect(scout.agrees).toBe(true);
    expect(visit.observed).toBe(15);
    expect(visit.assumed).toBe(10);
    expect(visit.agrees).toBe(false);
  });

  it("accumulates samples across weeks (mode over the full history)", () => {
    const w1 = recordCostWeek(empty, 2027, 1, [{ type: "VisitRecruitsSchool", hours: 15 }]);
    const w2 = recordCostWeek(w1.journal, 2027, 2, [
      { type: "VisitRecruitsSchool", hours: 15 },
      { type: "VisitRecruitsSchool", hours: 40 },
    ]);
    const visit = w2.reconciliation.find((r) => r.action === "visit")!;
    expect(visit.samples).toBe(3); // 1 from w1 + 2 from w2
    expect(visit.observed).toBe(15); // mode of [15, 15, 40]
  });

  it("re-recording the same week overwrites it (refresh-safe, no double count)", () => {
    const first = recordCostWeek(empty, 2027, 2, [{ type: "VisitRecruitsSchool", hours: 15 }]);
    const again = recordCostWeek(first.journal, 2027, 2, [{ type: "VisitRecruitsSchool", hours: 15 }]);
    const visit = again.reconciliation.find((r) => r.action === "visit")!;
    expect(visit.samples).toBe(1); // same week overwritten, not doubled
  });

  it("ignores 0-hour entries (offers / schedule-visit log 0, billed separately)", () => {
    const { reconciliation } = recordCostWeek(empty, 2027, 2, [
      { type: "OFFERSCHOLARSHIP", hours: 0 },
      { type: "SCHEDULEVISIT", hours: 0 },
    ]);
    expect(reconciliation).toEqual([]);
  });
});
