import type { GroupFacts } from "./facts.js";

/** A source of scouting prose. Implementations render group facts into text.
 *  The OpenAI provider is one; a test mock is another. The service treats any
 *  provider as best-effort and falls back to deterministic prose on failure. */
export interface ProseProvider {
  readonly name: string;
  /** Returns a map of group key -> prose. May omit groups or throw; the service
   *  handles both by falling back for the affected groups. */
  generate(facts: GroupFacts[]): Promise<Record<string, string>>;
}

export interface BriefingResult {
  group: string;
  prose: string;
  source: "llm" | "deterministic";
}
