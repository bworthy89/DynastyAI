import type { LlmClient } from "./llm.js";
import type { Blueprint } from "../analytics/blueprint.js";
import { proseNumbers } from "./guardrail.js";

// The LLM voices the Dynasty Points allocation as a concrete "put X into Y" call.
// The engine still owns every number (the value model set the split and the exact
// point amounts); the LLM only states them in a GM's voice. Guardrail: any prose
// citing a number not in the blueprint is rejected and the deterministic call is
// kept. No key / API error → deterministic.

const MAX_TOKENS = 512;

const numbersIn = proseNumbers; // digits AND spelled-out figures, so a worded fabrication can't slip past

/** Every number the engine put in the blueprint — the only figures the call may use. */
function allowedNumbers(bp: Blueprint): Set<number> {
  const set = new Set<number>([0, 1, 2, 3, 4, 5]);
  for (const n of numbersIn(JSON.stringify(bp))) set.add(n);
  return set;
}

const inventsNumber = (prose: string, allowed: Set<number>): boolean =>
  numbersIn(prose).some((n) => !allowed.has(n));

const SYSTEM = [
  "You are the general manager allocating your college-football program's annual Dynasty Points budget for the head coach.",
  "The analytics staff has ALREADY computed the exact split. Your job is to state the allocation as a direct recommendation in ONE or TWO sentences: name the EXACT point amount for EACH line (Facilities, Roster NIL, Recruits NIL, Staff) and lead with the biggest-marginal-gain line and a few words of why.",
  "STRICT: use ONLY numbers that appear in the data — the per-line point amounts, the percentages, and the remaining budget. Never invent a number. Be specific and confident; the coach wants to know exactly how much to put where.",
].join("\n");

class BlueprintWriter {
  constructor(private readonly client: LlmClient) {}

  async advise(bp: Blueprint): Promise<string | null> {
    const schema = {
      type: "object",
      properties: { allocationCall: { type: "string" } },
      required: ["allocationCall"],
      additionalProperties: false,
    };

    const parsed = (await this.client.complete({
      system: SYSTEM,
      user: JSON.stringify({
        remaining: bp.remaining,
        biggestGain: bp.topLineKey,
        lines: bp.lines.map((l) => ({ label: l.label, pct: l.pct, points: l.points, reason: l.reason })),
      }),
      schema,
      schemaName: "allocation_call",
      maxTokens: MAX_TOKENS,
      // Short re-statement of the engine's exact split — "low" keeps hidden
      // reasoning tokens from consuming the small budget and starving the output.
      reasoningEffort: "low",
    })) as { allocationCall?: string };
    return typeof parsed.allocationCall === "string" ? parsed.allocationCall : null;
  }
}

/** Overlay the LLM's allocation call on the blueprint where valid; keep the
 *  deterministic call otherwise. */
export async function applyBlueprintAdvice(
  bp: Blueprint,
  client?: LlmClient,
): Promise<{ allocationCall: string; allocationSource: "llm" | "deterministic" }> {
  if (!client) return { allocationCall: bp.allocationCall, allocationSource: "deterministic" };
  try {
    const voiced = await new BlueprintWriter(client).advise(bp);
    if (voiced && voiced.trim().length > 0 && !inventsNumber(voiced, allowedNumbers(bp))) {
      return { allocationCall: voiced.trim(), allocationSource: "llm" };
    }
  } catch {
    // fall through to deterministic
  }
  return { allocationCall: bp.allocationCall, allocationSource: "deterministic" };
}
