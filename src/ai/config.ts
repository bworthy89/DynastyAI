/** Model used to render engine-computed facts into scouting prose + judgment.
 *
 *  Default is gpt-5.6-sol (OpenAI's flagship tier). For lower cost with output
 *  still plenty for turning facts into a sentence, switch to "gpt-5.6-terra" or
 *  "gpt-5.6-luna". This app calls the OpenAI API with a user-supplied API key
 *  (billed as API credits); with no key the app falls back to deterministic
 *  prose and makes no calls. Swapping providers means only editing src/ai/openai.ts
 *  (the LlmClient implementation) — every advisor talks to the LlmClient interface. */
export const AI_MODEL = "gpt-5.6-sol";

/** Reasoning effort for the calls ("low" | "medium" | "high"). Set to "high" for
 *  the most considered judgment on the recommendation/prose calls (slower, pricier). */
export const AI_REASONING_EFFORT = "high" as const;

/** One batched call renders all ~10 groups; 2048 is ample headroom. */
export const AI_MAX_TOKENS = 2048;
