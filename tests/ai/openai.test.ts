import { describe, it, expect } from "vitest";
import { OpenAiClient } from "../../src/ai/openai.js";

// A minimal stand-in for the OpenAI SDK client that records the params and
// returns a canned structured reply.
function fakeOpenAI(content: string | null) {
  const calls: unknown[] = [];
  const client = {
    chat: {
      completions: {
        create: async (params: unknown) => {
          calls.push(params);
          return { choices: [{ message: { content } }] };
        },
      },
    },
  };
  return { client, calls };
}

describe("OpenAiClient", () => {
  it("issues a strict json_schema request and parses the JSON reply", async () => {
    const { client, calls } = fakeOpenAI(JSON.stringify({ QB: "solid room" }));
    const out = await new OpenAiClient(client as never).complete({
      system: "sys",
      user: "usr",
      schema: { type: "object" },
      schemaName: "groups",
      maxTokens: 512,
    });

    expect(out).toEqual({ QB: "solid room" });
    const params = calls[0] as Record<string, unknown>;
    expect(params.model).toBe("gpt-5.6-sol");
    expect(params.max_completion_tokens).toBe(512);
    expect(params.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "usr" },
    ]);
    expect((params.response_format as { type: string }).type).toBe("json_schema");
    expect((params.response_format as { json_schema: unknown }).json_schema).toMatchObject({ name: "groups", strict: true });
    expect(params.reasoning_effort).toBe("high"); // default from config
    expect(params.prompt_cache_key).toBe("dynastyai:groups"); // stable cache partition per advisor
  });

  it("honors a per-call reasoning-effort override", async () => {
    const { client, calls } = fakeOpenAI(JSON.stringify({}));
    await new OpenAiClient(client as never).complete({
      system: "s",
      user: "u",
      schema: {},
      schemaName: "scouting_prose",
      maxTokens: 100,
      reasoningEffort: "low",
    });
    const params = calls[0] as Record<string, unknown>;
    expect(params.reasoning_effort).toBe("low");
    expect(params.prompt_cache_key).toBe("dynastyai:scouting_prose");
  });

  it("returns an empty object when the reply has no content", async () => {
    const { client } = fakeOpenAI(null);
    const out = await new OpenAiClient(client as never).complete({ system: "", user: "", schema: {}, schemaName: "x", maxTokens: 10 });
    expect(out).toEqual({});
  });
});
