import { describe, it, expect } from "vitest";
import { summarizeTree, recommendCoach, type CoachAdvice } from "../../src/analytics/coach.js";
import type { Row } from "../../src/parser/load-table.js";

const row = (over: Partial<Row>): Row => ({ _row: 0, _isEmpty: false, CoachPointsSpent: 0, ...over });

describe("summarizeTree — one sub-tree's unlock state", () => {
  it("reads a fully-Locked sub-tree as not unlocked", () => {
    const t = summarizeTree(row({ TalentStatus0: "Locked", TalentStatus1: "Locked", TalentStatus2: "Locked" }), 0);
    expect(t.unlocked).toBe(false);
    expect(t.purchasable).toBe(0);
    expect(t.owned).toBe(0);
  });

  it("counts owned + purchasable nodes and points spent in an unlocked sub-tree", () => {
    const t = summarizeTree(
      row({ TalentStatus0: "Owned", TalentStatus1: "Purchasable", TalentStatus2: "NotOwned", TalentStatus17: "Purchasable", CoachPointsSpent: 110 }),
      2,
    );
    expect(t.unlocked).toBe(true);
    expect(t.owned).toBe(1);
    expect(t.purchasable).toBe(2);
    expect(t.pointsSpent).toBe(110);
    expect(t.index).toBe(2);
  });
});

const base = (over: Partial<CoachAdvice> = {}): CoachAdvice => ({
  present: true, isUser: true, name: "B. Worthy", archetype: "Motivator", specialty: "Quarterbacks",
  level: 1, prestige: "Cminus", points: 0, newToProgram: false, program: "Tulane",
  trees: [], unlockedTrees: 2, lockedTrees: 5, totalPurchasable: 0, totalSpent: 0,
  activeTreeName: "Motivator", activeTierCost: 15, activeTreeFlat: false,
  recommendation: "",
  ...over,
});

describe("recommendCoach — the next Coach-Point move", () => {
  it("tells you to earn points when you have none", () => {
    expect(recommendCoach(base({ points: 0 }), "rebuild").toLowerCase()).toContain("win games");
  });

  it("names the active tree and quotes the real per-tier cost when talents are open", () => {
    const r = recommendCoach(base({ points: 5, totalPurchasable: 8 }), "rebuild");
    expect(r).toContain("Motivator"); // the active tree, from DominantArchetype
    expect(r).toContain("15"); // the real Motivator tier cost
    expect(r).toContain("8"); // the purchasable count
  });

  it("targets the weakest position-group branches when they're supplied", () => {
    const r = recommendCoach(
      base({ points: 5, totalPurchasable: 8, focusBranches: ["Defensive Line (DL)", "Linebackers (LB)"] }),
      "rebuild",
    );
    expect(r).toContain("Defensive Line (DL)");
    expect(r).toContain("Linebackers (LB)");
  });

  it("recommends unlocking a named tree only with enough points and nothing purchasable", () => {
    const r = recommendCoach(
      base({ points: 6, totalPurchasable: 0, lockedTrees: 5, unlockName: "Strategist", unlockReq: "win 4 bowl games", unlockCategory: "recruiting" }),
      "contender",
    );
    expect(r.toLowerCase()).toContain("unlock");
    expect(r).toContain("Strategist");
  });

  it("does NOT recommend unlocking when points are too few", () => {
    const r = recommendCoach(base({ points: 1, totalPurchasable: 0, lockedTrees: 5, unlockName: "Strategist" }), "ascending");
    expect(r.toLowerCase()).not.toContain("unlock");
  });
});
