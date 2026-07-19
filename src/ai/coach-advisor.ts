import type { LlmClient } from "./llm.js";
import type { CoachAdvice } from "../analytics/coach.js";
import { proseNumbers } from "./guardrail.js";

// Voices the Coach-Point recommendation in a coach's voice. The engine owns every
// number (points, tree counts) and the deterministic call; the LLM only re-states
// it. Guardrail: any prose citing a number the engine didn't supply is rejected
// and the deterministic recommendation is kept. No key / API error → deterministic.

const MAX_TOKENS = 400;

const numbersIn = proseNumbers; // digits AND spelled-out figures, so a worded fabrication can't slip past

/** Every number the engine actually supplied (including those embedded in the tree
 *  costs and unlock-requirement text) is fair game; anything else is invented. */
function allowedNumbers(payload: string): Set<number> {
  const set = new Set<number>([0, 1, 2, 3]);
  for (const n of numbersIn(payload)) set.add(n);
  return set;
}

const invents = (prose: string, allowed: Set<number>): boolean => numbersIn(prose).some((n) => !allowed.has(n));

const SYSTEM = [
  "You advise a college-football head coach on their COACH POINTS — a currency SEPARATE from Dynasty Points that upgrades ONLY this coach's own talent tree (never coordinators).",
  "You are given the coach's active archetype tree, points available, talent-tree state (unlocked trees, locked trees, purchasable talents, points already spent), the real per-tier cost of the active tree, the roster's weakest position-group branches to target, a suggested tree to build toward unlocking (with its requirement), the program they coach at now, whether they just took the job, and the roster phase.",
  "Write ONE or TWO sentences recommending the next Coach-Point move, in a confident coaching voice. STRICT rules:",
  "- Only ever recommend spending points the coach HAS. If points is 0, tell them to earn points by winning games / hitting AD goals — do NOT invent a spending plan.",
  "- Recommend spending on already-purchasable talents in their ACTIVE tree first; when weak branches are provided, steer the points into those branches by name.",
  "- Recommend UNLOCKING the suggested tree ONLY when they have enough points AND no purchasable talents are queued AND it fits the program/roster.",
  "- Tune to the program + roster phase: a rebuild leans recruiting/development; a contender leans game-day/roster management.",
  "- If they just took the job, note their unlocked talents carry over to the new program.",
  "- You MAY name the active tree, the target branches, and the suggested unlock tree — but ONLY using the exact names provided. Use ONLY the numbers provided. Never invent a talent name, a point cost, or a count.",
].join("\n");

/** Overlay the LLM's voicing on the deterministic Coach-Point recommendation
 *  where valid; keep the deterministic call otherwise. */
export async function applyCoachAdvice(
  advice: CoachAdvice,
  phase: string,
  client?: LlmClient,
): Promise<{ prose: string; usingLlm: boolean }> {
  if (!client || !advice.present) return { prose: advice.recommendation, usingLlm: false };
  try {
    const schema = {
      type: "object",
      properties: { recommendation: { type: "string" } },
      required: ["recommendation"],
      additionalProperties: false,
    };
    const user = JSON.stringify({
      archetype: advice.archetype,
      specialty: advice.specialty,
      activeTree: advice.activeTreeName,
      activeTreeCostPerTier: advice.activeTierCost,
      activeTreeSingleTier: advice.activeTreeFlat,
      points: advice.points,
      unlockedTrees: advice.unlockedTrees,
      lockedTrees: advice.lockedTrees,
      purchasableTalents: advice.totalPurchasable,
      pointsSpent: advice.totalSpent,
      weakBranchesToTarget: advice.focusBranches,
      suggestedUnlockTree: advice.unlockName,
      suggestedUnlockRequirement: advice.unlockReq,
      suggestedUnlockFocus: advice.unlockCategory,
      program: advice.program,
      phase,
      newToProgram: advice.newToProgram,
    });
    const parsed = (await client.complete({
      system: SYSTEM,
      user,
      schema,
      schemaName: "coach_points",
      maxTokens: MAX_TOKENS,
      // Short re-statement of engine numbers — "low" keeps hidden reasoning tokens
      // from eating the small max_completion_tokens budget and starving the output.
      reasoningEffort: "low",
    })) as { recommendation?: string };
    const voiced = typeof parsed.recommendation === "string" ? parsed.recommendation.trim() : "";
    if (voiced.length > 0 && !invents(voiced, allowedNumbers(user))) return { prose: voiced, usingLlm: true };
  } catch {
    // fall through to deterministic
  }
  return { prose: advice.recommendation, usingLlm: false };
}
