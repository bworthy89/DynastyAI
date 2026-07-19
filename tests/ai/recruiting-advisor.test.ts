import { describe, it, expect } from "vitest";
import type { LlmClient } from "../../src/ai/llm.js";
import { applyRecruitingAdvice } from "../../src/ai/recruiting-advisor.js";
import type { RecruitView } from "../../src/analytics/recruiting.js";

const mkRecruit = (over: Partial<RecruitView> = {}): RecruitView => ({
  name: "Marcus Hill",
  position: "CB",
  stars: 4,
  overall: 80,
  homeState: "GA",
  pipeline: "Georgia",
  nationalRank: 40,
  positionRank: 4,
  priority: 88,
  winPct: 58,
  needStatus: "Critical",
  recommendation: "Go all-in", // engine's deterministic call (the fallback)
  reason: "Deterministic reason.",
  factors: { talent: 80, need: 100, commit: 58, dev: 100 },
  influence: { you: 70, topRival: 50, topRivalName: "Georgia" },
  rank: 1,
  rankSize: 5,
  momentum: "flat",
  allocatedHours: 0,
  actions: [],
  hoursSpent: 0,
  scholarship: "None",
  favorite: false,
  nil: { expectation: 0, offer: 0, offerPct: 0, status: "none", floorRaised: false },
  suggestedNil: { amount: 0, pct: 0, tag: "none" },
  stage: "top10",
  stageLabel: "Top 10",
  flip: { locked: false, note: "" },
  ...over,
});

const groups = [
  { group: "CB", name: "Cornerback", windows: { now: "Critical", plusTwo: "Critical" }, graduating: 2, count: 6 },
];

// A mock LlmClient that returns a canned structured-output object.
const mockClient = (decisions: Record<string, unknown>): LlmClient =>
  ({ complete: async () => decisions }) as LlmClient;

describe("applyRecruitingAdvice", () => {
  it("keeps the deterministic call when no client is given", async () => {
    const recruits = [mkRecruit()];
    const out = await applyRecruitingAdvice(recruits, groups);
    expect(out.usingLlm).toBe(false);
    expect(out.recruits[0].recommendation).toBe("Go all-in");
  });

  it("overlays Claude's recommendation + why when valid", async () => {
    const recruits = [mkRecruit()];
    const client = mockClient({ "0:Marcus Hill": { recommendation: "Secure now", why: "A 4-star corner who fills a critical need." } });
    const out = await applyRecruitingAdvice(recruits, groups, client);
    expect(out.usingLlm).toBe(true);
    expect(out.recruits[0].recommendation).toBe("Secure now");
    expect(out.recruits[0].reason).toBe("A 4-star corner who fills a critical need.");
  });

  it("falls back when the why invents a number not in the facts", async () => {
    const recruits = [mkRecruit()];
    const client = mockClient({ "0:Marcus Hill": { recommendation: "Secure now", why: "A 91-rated stud." } }); // 91 not in facts
    const out = await applyRecruitingAdvice(recruits, groups, client);
    expect(out.usingLlm).toBe(false);
    expect(out.recruits[0].recommendation).toBe("Go all-in"); // deterministic kept
  });

  it("falls back when the recommendation isn't an allowed label", async () => {
    const recruits = [mkRecruit()];
    const client = mockClient({ "0:Marcus Hill": { recommendation: "Sign him immediately", why: "Great fit." } });
    const out = await applyRecruitingAdvice(recruits, groups, client);
    expect(out.usingLlm).toBe(false);
    expect(out.recruits[0].recommendation).toBe("Go all-in");
  });

  it("falls back cleanly when the API call throws", async () => {
    const recruits = [mkRecruit()];
    const boom = { complete: async () => { throw new Error("no network"); } } as LlmClient;
    const out = await applyRecruitingAdvice(recruits, groups, boom);
    expect(out.usingLlm).toBe(false);
    expect(out.recruits[0].recommendation).toBe("Go all-in");
  });
});
