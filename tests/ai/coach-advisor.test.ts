import { describe, it, expect } from "vitest";
import type { LlmClient } from "../../src/ai/llm.js";
import { applyCoachAdvice } from "../../src/ai/coach-advisor.js";
import type { CoachAdvice } from "../../src/analytics/coach.js";

const advice = (over: Partial<CoachAdvice> = {}): CoachAdvice => ({
  present: true, isUser: true, name: "B. Worthy", archetype: "Motivator", specialty: "Quarterbacks",
  level: 1, prestige: "Cminus", points: 5, newToProgram: false, program: "Tulane",
  trees: [], unlockedTrees: 5, lockedTrees: 8, totalPurchasable: 8, totalSpent: 25, recommendation: "DET REC",
  ...over,
});

const mock = (recommendation: string): LlmClient => ({ complete: async () => ({ recommendation }) }) as LlmClient;

describe("applyCoachAdvice", () => {
  it("keeps the deterministic recommendation with no client", async () => {
    const out = await applyCoachAdvice(advice(), "rebuild");
    expect(out.usingLlm).toBe(false);
    expect(out.prose).toBe("DET REC");
  });

  it("uses the LLM voicing when it only cites supplied numbers", async () => {
    const out = await applyCoachAdvice(advice(), "rebuild", mock("Spend your 5 points on the 8 open talents in your unlocked trees."));
    expect(out.usingLlm).toBe(true);
    expect(out.prose).toContain("8 open talents");
  });

  it("rejects prose that invents a number, keeping the deterministic call", async () => {
    const out = await applyCoachAdvice(advice(), "rebuild", mock("Unlock the elite tree for 12 points.")); // 12 not supplied
    expect(out.usingLlm).toBe(false);
    expect(out.prose).toBe("DET REC");
  });

  it("falls back cleanly when the call throws", async () => {
    const boom = { complete: async () => { throw new Error("no net"); } } as LlmClient;
    const out = await applyCoachAdvice(advice(), "rebuild", boom);
    expect(out.usingLlm).toBe(false);
  });

  it("stays deterministic when the coach is absent", async () => {
    const out = await applyCoachAdvice(advice({ present: false, recommendation: "" }), "rebuild", mock("anything"));
    expect(out.usingLlm).toBe(false);
  });
});
