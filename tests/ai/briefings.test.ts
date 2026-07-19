import { describe, it, expect, vi } from "vitest";
import type { LlmClient } from "../../src/ai/llm.js";
import { analyzeRoster } from "../../src/analytics/engine.js";
import { buildFacts, type GroupFacts } from "../../src/ai/facts.js";
import { deterministicBriefing } from "../../src/ai/deterministic.js";
import { passesGuardrail, inventedNumbers } from "../../src/ai/guardrail.js";
import { BriefingService } from "../../src/ai/service.js";
import { LlmProseProvider } from "../../src/ai/prose-provider.js";
import type { ProseProvider } from "../../src/ai/types.js";

const FIXTURE = "tests/fixtures/save-export";

const mkFacts = (over: Partial<GroupFacts> = {}): GroupFacts => ({
  group: "RB", name: "Running Back", count: 4, topOverall: 89, score: 86, status: "Elite",
  now: "Elite", next: "Good", plusTwo: "Critical",
  graduating: 3, bestReturner: 84, devTalentReturning: 1, ...over,
});

describe("buildFacts", () => {
  const facts = buildFacts(analyzeRoster(FIXTURE));
  it("produces one fact record per group with the human name", () => {
    expect(facts).toHaveLength(10);
    const rb = facts.find((f) => f.group === "RB")!;
    expect(rb.name).toBe("Running Back");
    expect(rb.topOverall).toBe(89);
    expect(rb.graduating).toBeGreaterThanOrEqual(0);
  });
});

describe("deterministicBriefing", () => {
  it("writes prose and never invents a number (passes its own guardrail)", () => {
    for (const status of ["Elite", "Good", "Adequate", "Critical"] as const) {
      const f = mkFacts({ status, now: status });
      const prose = deterministicBriefing(f);
      expect(prose.length).toBeGreaterThan(20);
      expect(passesGuardrail(prose, f)).toBe(true);
    }
  });
});

describe("guardrail", () => {
  it("accepts prose that uses only supplied + structural numbers", () => {
    const f = mkFacts();
    expect(passesGuardrail("An 89 leads the room; 3 of 4 depart within two years, best returner 84.", f)).toBe(true);
  });
  it("rejects prose containing an invented rating", () => {
    const f = mkFacts({ topOverall: 82 });
    expect(inventedNumbers("A 91-rated stud anchors it.", f)).toEqual([91]);
    expect(passesGuardrail("A 91-rated stud anchors it.", f)).toBe(false);
  });
  it("rejects an invented calendar year", () => {
    const f = mkFacts();
    expect(passesGuardrail("Thin by 2028.", f)).toBe(false);
  });
});

describe("BriefingService", () => {
  const facts = [mkFacts({ group: "RB" }), mkFacts({ group: "WR", topOverall: 92, status: "Elite", plusTwo: "Good" })];

  it("uses deterministic prose when no provider is configured", async () => {
    const out = await new BriefingService().brief(facts);
    expect(out.every((b) => b.source === "deterministic")).toBe(true);
  });

  it("uses LLM prose that passes the guardrail", async () => {
    const provider: ProseProvider = {
      name: "mock",
      generate: async () => ({ RB: "Deep and talented today.", WR: "A 92 headlines it." }),
    };
    const out = await new BriefingService(provider).brief(facts);
    expect(out.find((b) => b.group === "RB")!.source).toBe("llm");
    expect(out.find((b) => b.group === "WR")!.source).toBe("llm");
  });

  it("falls back to deterministic for a group whose LLM prose invents a number", async () => {
    const provider: ProseProvider = {
      name: "mock",
      generate: async () => ({ RB: "A 77-rated back leads it.", WR: "A 92 headlines it." }),
    };
    const out = await new BriefingService(provider).brief(facts);
    expect(out.find((b) => b.group === "RB")!.source).toBe("deterministic"); // 77 not in facts
    expect(out.find((b) => b.group === "WR")!.source).toBe("llm");
  });

  it("falls back entirely when the provider throws", async () => {
    const provider: ProseProvider = { name: "boom", generate: async () => { throw new Error("no key"); } };
    const out = await new BriefingService(provider).brief(facts);
    expect(out.every((b) => b.source === "deterministic")).toBe(true);
  });

  it("caches by facts hash and does not re-call the provider", async () => {
    const generate = vi.fn(async () => ({ RB: "Deep today.", WR: "A 92 headlines it." }));
    const service = new BriefingService({ name: "mock", generate });
    await service.brief(facts);
    await service.brief(facts);
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

describe("LlmProseProvider", () => {
  it("sends facts through the LlmClient and returns the parsed reply (mock client)", async () => {
    const complete = vi.fn(async (_req: { schemaName: string }) => ({ RB: "Elite backfield.", WR: "Loaded." }));
    const fakeClient = { complete } as unknown as LlmClient;
    const provider = new LlmProseProvider(fakeClient);
    const out = await provider.generate([mkFacts({ group: "RB" }), mkFacts({ group: "WR" })]);
    expect(out).toEqual({ RB: "Elite backfield.", WR: "Loaded." });
    expect(complete).toHaveBeenCalledOnce();
    // The request carries the strict-schema name and the facts as the user message.
    expect(complete.mock.calls[0][0]).toMatchObject({ schemaName: "scouting_prose" });
  });
});
