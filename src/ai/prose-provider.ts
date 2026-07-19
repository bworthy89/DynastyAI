import type { LlmClient } from "./llm.js";
import type { ProseProvider } from "./types.js";
import type { GroupFacts } from "./facts.js";
import { AI_MAX_TOKENS } from "./config.js";

const SYSTEM = [
  "You are a college-football scouting writer for a head coach's dynasty dashboard.",
  "You are given COMPUTED facts about each position group. Write a one-to-two sentence scouting note per group, in a plain, confident coach's voice.",
  "",
  "STRICT RULES:",
  "- Use ONLY the numbers provided in the facts. Never invent a player rating, a count, or a year.",
  '- Refer to the projection horizon as "two years" or "the next two cycles" — never a calendar year.',
  "- Explain the group's strength today and its two-year trajectory (whether it holds, thins, or falls off).",
  "- No preamble, no headings, no lists. Just the prose sentence(s).",
].join("\n");

/** Renders group facts into scouting prose via the configured LLM (an LlmClient).
 *  Failures propagate so the BriefingService can fall back to deterministic prose. */
export class LlmProseProvider implements ProseProvider {
  readonly name = "openai";

  constructor(private readonly client: LlmClient) {}

  async generate(facts: GroupFacts[]): Promise<Record<string, string>> {
    const schema = {
      type: "object",
      properties: Object.fromEntries(facts.map((f) => [f.group, { type: "string" }])),
      required: facts.map((f) => f.group),
      additionalProperties: false,
    };

    return (await this.client.complete({
      system: SYSTEM,
      user: JSON.stringify({ groups: facts }),
      schema,
      schemaName: "scouting_prose",
      maxTokens: AI_MAX_TOKENS,
      reasoningEffort: "low", // pure fact→sentence; low keeps it fast/cheap
    })) as Record<string, string>;
  }
}
