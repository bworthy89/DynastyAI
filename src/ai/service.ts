import type { GroupFacts } from "./facts.js";
import { deterministicBriefing } from "./deterministic.js";
import { passesGuardrail } from "./guardrail.js";
import type { ProseProvider, BriefingResult } from "./types.js";

/** Produces one scouting briefing per group. Tries the configured prose provider
 *  (an LLM), validates each result against the guardrail, and falls back to
 *  deterministic prose for any group the provider omits, fails, or that fails the
 *  guardrail. Results are cached by a hash of the facts so re-opening the same
 *  save does not re-call the provider. With no provider it is fully deterministic. */
export class BriefingService {
  private cache = new Map<string, Record<string, BriefingResult>>();

  constructor(private readonly provider?: ProseProvider) {}

  async brief(facts: GroupFacts[]): Promise<BriefingResult[]> {
    const key = cacheKey(facts);
    const cached = this.cache.get(key);
    if (cached) return facts.map((f) => cached[f.group]);

    let llm: Record<string, string> = {};
    if (this.provider) {
      try {
        llm = await this.provider.generate(facts);
      } catch {
        llm = {}; // any provider failure → deterministic for every group
      }
    }

    const results: Record<string, BriefingResult> = {};
    for (const f of facts) {
      const candidate = llm[f.group]?.trim();
      if (candidate && passesGuardrail(candidate, f)) {
        results[f.group] = { group: f.group, prose: candidate, source: "llm" };
      } else {
        results[f.group] = { group: f.group, prose: deterministicBriefing(f), source: "deterministic" };
      }
    }

    this.cache.set(key, results);
    return facts.map((f) => results[f.group]);
  }
}

function cacheKey(facts: GroupFacts[]): string {
  return facts
    .map((f) => `${f.group}:${f.score}:${f.count}:${f.now}${f.next}${f.plusTwo}:${f.topOverall}:${f.graduating}:${f.bestReturner}`)
    .join("|");
}
