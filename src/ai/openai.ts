import type OpenAI from "openai";
import { AI_MODEL, AI_REASONING_EFFORT } from "./config.js";
import type { LlmClient, LlmRequest } from "./llm.js";

// The OpenAI implementation of the LlmClient boundary. Uses Chat Completions with
// strict Structured Outputs (response_format: json_schema, strict) so the reply
// is guaranteed to match the schema, then parses it. This is the ONLY file that
// knows the app talks to OpenAI — swapping models is src/ai/config.ts, swapping
// providers is a new LlmClient here.

export class OpenAiClient implements LlmClient {
  constructor(private readonly client: OpenAI) {}

  async complete(req: LlmRequest): Promise<Record<string, unknown>> {
    const completion = await this.client.chat.completions.create({
      model: AI_MODEL,
      max_completion_tokens: req.maxTokens,
      reasoning_effort: req.reasoningEffort ?? AI_REASONING_EFFORT,
      // Route each advisor's stable system-prompt prefix to a consistent cache
      // partition, improving prompt-cache hit rate for the calls that clear the
      // 1024-token minimum. (Auto prefix caching still applies; this just pins it.)
      prompt_cache_key: `dynastyai:${req.schemaName}`,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: req.schemaName, strict: true, schema: req.schema },
      },
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);

    const content = completion.choices[0]?.message?.content;
    if (!content) return {};
    return JSON.parse(content) as Record<string, unknown>;
  }
}
