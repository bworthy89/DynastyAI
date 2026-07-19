// The provider-agnostic LLM boundary. Every advisor (scouting prose, the GM plan,
// recruiting calls, the briefing, the allocation call) talks to this interface,
// so switching providers or models is confined to the implementation
// (src/ai/openai.ts) — nothing else in the app knows which LLM is behind it.

export interface LlmRequest {
  /** System / instruction prompt. */
  system: string;
  /** The user message content (usually a JSON string of the computed facts). */
  user: string;
  /** JSON Schema the response object must match (strict structured output). */
  schema: object;
  /** A short name for the schema (required by the structured-output API). Also
   *  doubles as the prompt-cache-key namespace and the response-cache partition. */
  schemaName: string;
  /** Output token budget. */
  maxTokens: number;
  /** Per-call reasoning effort override; defaults to AI_REASONING_EFFORT.
   *  (Pure fact→prose calls use "low"; judgment calls stay on the default.) */
  reasoningEffort?: "low" | "medium" | "high";
}

export interface LlmClient {
  /** Run one structured-output completion and return the parsed JSON object. */
  complete(req: LlmRequest): Promise<Record<string, unknown>>;
}
