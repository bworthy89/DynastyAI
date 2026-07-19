import { describe, it, expect } from "vitest";
import {
  COACH_TREES,
  treeForArchetype,
  nextTierCost,
  treesForPhase,
  type CatalogTree,
} from "../../src/analytics/coach-catalog.js";

describe("coach catalog — the hardcoded CFB27 tree data", () => {
  it("has the 13 known trees, each with a cost model and branches", () => {
    const keys = COACH_TREES.map((t) => t.key);
    for (const k of ["recruiter", "tactician", "motivator", "ceo", "program-builder", "rainmaker", "visionary"]) {
      expect(keys).toContain(k);
    }
    for (const t of COACH_TREES) {
      expect(t.tierCosts.length).toBeGreaterThan(0);
      expect(t.tierCosts.length).toBe(t.maxTier);
      expect(t.branches.length).toBeGreaterThan(0);
    }
  });

  it("matches a coach's DominantArchetype to their active tree (case-insensitive)", () => {
    const t = treeForArchetype("Motivator");
    expect(t?.name).toBe("Motivator");
    expect(t?.category).toBe("development");
    expect(treeForArchetype("motivator")?.key).toBe("motivator");
    expect(treeForArchetype("Recruiter")?.category).toBe("recruiting");
  });

  it("returns null for an unknown archetype", () => {
    expect(treeForArchetype("")).toBeNull();
    expect(treeForArchetype("Nonsense")).toBeNull();
  });

  it("reads the real per-tier cost, including escalating trees", () => {
    const motivator = treeForArchetype("Motivator") as CatalogTree;
    expect(nextTierCost(motivator, 0)).toBe(15); // tier 1
    expect(nextTierCost(motivator, 2)).toBe(25); // tier 3
    const recruiter = treeForArchetype("Recruiter") as CatalogTree;
    expect(nextTierCost(recruiter, 0)).toBe(8); // flat 8/tier
    expect(nextTierCost(recruiter, 3)).toBe(8);
  });

  it("orders trees by phase fit — recruiting/development first for a rebuild", () => {
    const rebuild = treesForPhase("rebuild");
    expect(["recruiting", "development"]).toContain(rebuild[0].category);
    const contender = treesForPhase("contender");
    expect(["gameday", "program"]).toContain(contender[0].category);
  });

  it("prefers an available base tree over one behind an unlock grind", () => {
    // Recruiter (base, recruiting) should beat Elite Recruiter (unlock-gated) for a rebuild.
    expect(treesForPhase("rebuild")[0].key).toBe("recruiter");
  });
});
