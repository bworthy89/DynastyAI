import { describe, it, expect } from "vitest";
import { CachingLlmClient } from "../../src/ai/caching-llm.js";
import type { LlmClient, LlmRequest } from "../../src/ai/llm.js";

const req = (over: Partial<LlmRequest> = {}): LlmRequest => ({
  system: "sys",
  user: "usr",
  schema: {},
  schemaName: "x",
  maxTokens: 10,
  ...over,
});

/** A counting inner client that returns a unique object per call. */
function counting(): { client: LlmClient; calls: () => number } {
  let n = 0;
  return {
    client: { complete: async () => ({ n: ++n }) },
    calls: () => n,
  };
}

describe("CachingLlmClient", () => {
  it("serves an identical request from cache without calling the inner client again", async () => {
    const { client, calls } = counting();
    const c = new CachingLlmClient(client, new Map());
    const a = await c.complete(req());
    const b = await c.complete(req());
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 }); // same cached object
    expect(calls()).toBe(1); // inner hit once
  });

  it("misses when the user facts differ", async () => {
    const { client, calls } = counting();
    const c = new CachingLlmClient(client, new Map());
    await c.complete(req({ user: "week1" }));
    await c.complete(req({ user: "week2" }));
    expect(calls()).toBe(2);
  });

  it("keys on reasoning effort and schema, not just the messages", async () => {
    const { client, calls } = counting();
    const c = new CachingLlmClient(client, new Map());
    await c.complete(req({ reasoningEffort: "low" }));
    await c.complete(req({ reasoningEffort: "high" }));
    await c.complete(req({ schemaName: "other" }));
    expect(calls()).toBe(3);
  });

  it("evicts the oldest entry once past the cap", async () => {
    const { client, calls } = counting();
    const cache = new Map();
    const c = new CachingLlmClient(client, cache, 2);
    await c.complete(req({ user: "a" }));
    await c.complete(req({ user: "b" }));
    await c.complete(req({ user: "c" })); // evicts "a"
    expect(cache.size).toBe(2);
    await c.complete(req({ user: "a" })); // re-computed (was evicted)
    expect(calls()).toBe(4);
  });

  it("does not collide when a field boundary shifts (delimited key, not concatenation)", async () => {
    const { client, calls } = counting();
    const c = new CachingLlmClient(client, new Map());
    await c.complete(req({ system: "a b", user: "c" }));
    await c.complete(req({ system: "a", user: "b c" })); // same naive concatenation, different request
    expect(calls()).toBe(2);
  });

  it("keeps a recently-used entry hot (LRU, not FIFO)", async () => {
    const { client, calls } = counting();
    const c = new CachingLlmClient(client, new Map(), 2);
    await c.complete(req({ user: "a" })); // call 1
    await c.complete(req({ user: "b" })); // call 2
    await c.complete(req({ user: "a" })); // cache hit → refreshes a's recency
    await c.complete(req({ user: "c" })); // evicts b (least-recently-used), keeps a
    await c.complete(req({ user: "a" })); // still cached → no new call
    expect(calls()).toBe(3);
  });

  it("does not cache a failed call", async () => {
    let n = 0;
    const inner: LlmClient = {
      complete: async () => {
        n += 1;
        if (n === 1) throw new Error("boom");
        return { ok: true };
      },
    };
    const c = new CachingLlmClient(inner, new Map());
    await expect(c.complete(req())).rejects.toThrow("boom");
    const second = await c.complete(req()); // retried, not a cached error
    expect(second).toEqual({ ok: true });
  });
});
