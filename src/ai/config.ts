/** Model used to render engine-computed facts into scouting prose.
 *
 *  Default is claude-opus-4-8 (best prose quality). For roughly 5x lower cost
 *  with output that is still plenty for turning facts into a sentence, switch to
 *  "claude-haiku-4-5". This app calls the Anthropic API with a user-supplied API
 *  key (billed as API credits, separate from any Claude subscription); with no
 *  key the app falls back to deterministic prose and makes no calls. */
export const AI_MODEL = "claude-opus-4-8";

/** One batched call renders all ~10 groups; 2048 is ample headroom. */
export const AI_MAX_TOKENS = 2048;
