import Anthropic from "@anthropic-ai/sdk";
import type { ProseProvider } from "./types.js";
import type { GroupFacts } from "./facts.js";
import { AI_MODEL, AI_MAX_TOKENS } from "./config.js";

const SYSTEM = [
  "You are a college-football scouting writer for a head coach's dynasty dashboard.",
  "You are given COMPUTED facts about each position group. Write a one-to-two sentence scouting note per group, in a plain, confident coach's voice.",
  "",
  "STRICT RULES:",
  "- Use ONLY the numbers provided in the facts. Never invent a player rating, a count, or a year.",
  "- Refer to the projection horizon as \"two years\" or \"the next two cycles\" — never a calendar year.",
  "- Explain the group's strength today and its two-year trajectory (whether it holds, thins, or falls off).",
  "- No preamble, no headings, no lists. Just the prose sentence(s).",
].join("\n");

/** Renders group facts into scouting prose via the Anthropic API. Constructed
 *  with a default `new Anthropic()` (which resolves an API key from the
 *  environment); pass a client explicitly for tests. Failures propagate so the
 *  BriefingService can fall back to deterministic prose. */
export class ClaudeProseProvider implements ProseProvider {
  readonly name = "claude";
  private readonly client: Anthropic;

  constructor(client?: Anthropic) {
    this.client = client ?? new Anthropic();
  }

  async generate(facts: GroupFacts[]): Promise<Record<string, string>> {
    const schema = {
      type: "object",
      properties: Object.fromEntries(facts.map((f) => [f.group, { type: "string" }])),
      required: facts.map((f) => f.group),
      additionalProperties: false,
    };

    const res = await this.client.messages.create({
      model: AI_MODEL,
      max_tokens: AI_MAX_TOKENS,
      system: SYSTEM,
      output_config: { format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: JSON.stringify({ groups: facts }) }],
    } as Anthropic.MessageCreateParamsNonStreaming);

    const block = res.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") return {};
    return JSON.parse(block.text) as Record<string, string>;
  }
}
