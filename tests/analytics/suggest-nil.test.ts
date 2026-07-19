import { describe, it, expect } from "vitest";
import { suggestBoardNil } from "../../src/analytics/recruiting.js";
import { recruitNilBudget } from "../../src/analytics/gm-plan.js";
import type { RecruitView } from "../../src/analytics/recruiting.js";

let seq = 0;
function rec(priority: number, winPct: number, expectation: number): RecruitView {
  seq += 1;
  return {
    name: `R${seq}`,
    position: "HB",
    stars: 4,
    overall: 80,
    homeState: "",
    pipeline: "",
    nationalRank: 0,
    positionRank: 0,
    priority,
    winPct,
    needStatus: "Adequate",
    recommendation: "",
    reason: "",
    factors: { talent: 0, need: 0, commit: 0, dev: 0 },
    influence: { you: 0, topRival: 0, topRivalName: "" },
    hoursSpent: 0,
    scholarship: "None",
    favorite: false,
    nil: { expectation, offer: 0, offerPct: 0, status: "none", floorRaised: false },
    stage: "top10",
    stageLabel: "Top 10",
    flip: { locked: false, note: "" },
  } as RecruitView;
}

describe("suggestBoardNil — fund at expectation, push if needed", () => {
  it("funds a winnable target at its expectation (100%)", () => {
    const p = suggestBoardNil([rec(80, 80, 100)], 1000);
    expect(p.suggestions[0].tag).toBe("ask");
    expect(p.suggestions[0].amount).toBe(100);
    expect(p.suggestions[0].pct).toBe(100);
  });

  it("pushes above expectation for a high-priority target you're not winning", () => {
    const p = suggestBoardNil([rec(88, 40, 100)], 1000);
    expect(p.suggestions[0].tag).toBe("push");
    expect(p.suggestions[0].amount).toBeGreaterThan(100);
  });

  it("never pushes past the ~140% cap", () => {
    const p = suggestBoardNil([rec(100, 0, 100)], 1000); // max priority, losing badly
    expect(p.suggestions[0].amount).toBeLessThanOrEqual(140);
  });

  it("does not push a target you're already winning, even at high priority", () => {
    const p = suggestBoardNil([rec(95, 85, 100)], 1000);
    expect(p.suggestions[0].tag).toBe("ask");
    expect(p.suggestions[0].amount).toBe(100);
  });

  it("snaps a trivial push down to at-ask — no floor-raising for a negligible edge", () => {
    // Mid priority, mildly contested (like a fresh preseason board): the raw push
    // is tiny, so it's not worth permanently raising the floor.
    const p = suggestBoardNil([rec(63, 51, 120)], 1000);
    expect(p.suggestions[0].tag).toBe("ask");
    expect(p.suggestions[0].amount).toBe(120);
  });

  it("funds in priority order and holds what the budget can't cover", () => {
    const p = suggestBoardNil([rec(50, 80, 100), rec(90, 80, 100)], 100); // budget covers one
    expect(p.suggestions[1].tag).toBe("ask"); // priority 90 funded
    expect(p.suggestions[1].amount).toBe(100);
    expect(p.suggestions[0].tag).toBe("hold"); // priority 50 held
    expect(p.suggestions[0].amount).toBe(0);
    expect(p.total).toBe(100);
    expect(p.funded).toBe(1);
  });

  it("never recommends below a floor you already committed", () => {
    // Winnable (no push warranted) so the raw desire sits at expectation 100 — but
    // an existing 130 offer is the floor you created; dropping to 100 is a live
    // influence penalty, so the suggestion holds at the floor.
    const r = rec(80, 80, 100);
    r.nil = { expectation: 100, offer: 130, offerPct: 130, status: "over", floorRaised: true };
    const p = suggestBoardNil([r], 1000);
    expect(p.suggestions[0].amount).toBeGreaterThanOrEqual(130);
  });

  it("tags a recruit with no known expectation as 'none' (no number to suggest)", () => {
    const p = suggestBoardNil([rec(80, 50, 0)], 1000);
    expect(p.suggestions[0].tag).toBe("none");
    expect(p.suggestions[0].amount).toBe(0);
  });

  it("reports the funded total and count", () => {
    const p = suggestBoardNil([rec(80, 80, 100), rec(70, 80, 120)], 1000);
    expect(p.total).toBe(220);
    expect(p.funded).toBe(2);
  });
});

describe("recruitNilBudget — the recruit-NIL line of the blueprint", () => {
  it("is the recruitsNil percentage of the remaining budget", () => {
    expect(recruitNilBudget({ remaining: 4000, lines: [{ key: "recruitsNil", pct: 20 }] })).toBe(800);
  });

  it("is zero when there is no recruitsNil line", () => {
    expect(recruitNilBudget({ remaining: 4000, lines: [{ key: "staff", pct: 20 }] })).toBe(0);
  });
});
