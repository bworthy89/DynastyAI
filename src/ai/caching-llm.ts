import type { LlmClient, LlmRequest } from "./llm.js";

// A caching decorator around any LlmClient: identical requests return the prior
// result without a second API call. This is the big cost win for the Refresh /
// re-open flow — re-analyzing an UNCHANGED save makes zero LLM calls (100% off),
// which prompt caching (an input-prefix discount) can't do. The cache is shared
// via a Map the caller owns, so it survives across analyses within the process.
// Failures are never cached, so a transient error retries next time.

export class CachingLlmClient implements LlmClient {
  constructor(
    private readonly inner: LlmClient,
    private readonly cache: Map<string, Record<string, unknown>>,
    private readonly maxEntries = 200,
  ) {}

  async complete(req: LlmRequest): Promise<Record<string, unknown>> {
    const key = this.keyFor(req);
    const hit = this.cache.get(key);
    if (hit) {
      // LRU: move the key to the most-recent end so a frequently-reused entry
      // isn't evicted ahead of a one-off that hasn't been touched since insertion.
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }

    const out = await this.inner.complete(req); // errors propagate, uncached
    if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value; // Map keeps insertion order
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, out);
    return out;
  }

  /** Everything that changes the output: which prompt, which facts, which schema,
   *  which reasoning effort. (Model is a build-time constant, so the in-memory
   *  cache resets with it on restart.) Joined on U+0000, which can't appear in the
   *  prompt text, so field boundaries can never run together and collide. */
  private keyFor(req: LlmRequest): string {
    return [req.reasoningEffort ?? "", req.schemaName, req.system, req.user].join("\u0000");
  }
}
