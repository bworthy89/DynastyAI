import type { LlmClient } from "./llm.js";
import type { RecruitView } from "../analytics/recruiting.js";
import { POSITION_TO_GROUP, GROUP_NAMES, type GroupKey } from "../analytics/config.js";
import { proseNumbers } from "./guardrail.js";

// Lets the LLM make the recruiting CALL (the recommendation) and write the WHY,
// working strictly from the engine's computed facts. The engine still owns every
// number (priority, win %, need, influence); the LLM only chooses the action and
// explains the trade-off. A missing key, an API error, an out-of-set label, or a
// why that invents a number all fall back to the deterministic call per-recruit.

const RECOMMENDATIONS = ["Secure now", "Go all-in", "Swing", "Reduce", "Drop target"] as const;

// The whole board is one batched call, so the token budget must scale with it — a
// base plus ~per-recruit headroom (an enum + a 1–2 sentence why), capped so a huge
// board can't exceed the model limit. A flat budget truncated large boards, and a
// truncated reply fails JSON.parse and discards the ENTIRE batch to deterministic.
const tokenBudget = (count: number): number => Math.min(8192, 512 + count * 120);

const SYSTEM = [
  "You are a college-football recruiting coordinator advising a head coach on their board.",
  "For each recruit you are given COMPUTED facts: star rating, overall, a 0-100 priority the staff's model produced, win probability, the position group's roster situation (now and projected two years out), and your influence vs. the leading rival.",
  "For each recruit, choose exactly one recommendation and write a one-to-two sentence rationale.",
  "",
  "RECOMMENDATION — pick one, exactly: " + RECOMMENDATIONS.join(", ") + ".",
  "Weigh roster need over raw stars: a lower-rated recruit at a position you'll be thin at is worth more than a blue-chip where you're stocked. Winnability matters — a low win probability at a low-need spot is a Drop; high priority and a real shot is Secure now or Go all-in.",
  "",
  "RATIONALE — STRICT RULES:",
  "- Use ONLY the numbers in the facts. Never invent a rating, rank, count, or year.",
  "- Explain the trade-off in a coach's voice (need vs. talent vs. winnability), e.g. why hours are better spent elsewhere.",
  "- No preamble. Just the sentence(s).",
].join("\n");

export interface RecruitDecision {
  recommendation: string;
  why: string;
}

interface RecruitFacts {
  id: string;
  name: string;
  position: string;
  stars: number;
  overall: number;
  priority: number;
  winPct: number;
  needStatus: string;
  rosterSituation: string;
  yourInfluence: number;
  leadingRivalInfluence: number;
  factors: { talent: number; need: number; commit: number; dev: number };
}

interface GroupContext {
  group: string;
  windows: { now: string; plusTwo: string };
  graduating: number;
  count: number;
}

function rosterSituation(groups: GroupContext[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const g of groups) {
    const name = GROUP_NAMES[g.group as GroupKey] ?? g.group;
    const depart = g.graduating > 0 ? `, ${g.graduating} of ${g.count} depart within two years` : "";
    out[g.group] = `${name} is ${g.windows.now} now, projects ${g.windows.plusTwo} in two years${depart}`;
  }
  return out;
}

function buildFacts(recruits: RecruitView[], groups: GroupContext[]): RecruitFacts[] {
  const situation = rosterSituation(groups);
  return recruits.map((r, i) => ({
    id: `${i}:${r.name}`,
    name: r.name,
    position: r.position,
    stars: r.stars,
    overall: r.overall,
    priority: r.priority,
    winPct: r.winPct,
    needStatus: r.needStatus,
    rosterSituation: situation[POSITION_TO_GROUP[r.position] ?? ""] ?? `${r.position} depth`,
    yourInfluence: r.influence.you,
    leadingRivalInfluence: r.influence.topRival,
    factors: r.factors,
  }));
}

/** Numbers a rationale may legitimately mention (from the facts + small structural ones). */
function allowedNumbers(f: RecruitFacts): Set<number> {
  const nums = [
    f.stars, f.overall, f.priority, f.winPct, f.yourInfluence, f.leadingRivalInfluence,
    f.factors.talent, f.factors.need, f.factors.commit, f.factors.dev,
  ];
  for (const m of f.rosterSituation.matchAll(/\d+/g)) nums.push(Number(m[0]));
  return new Set([...nums, 0, 1, 2, 3]);
}

function inventsNumber(prose: string, allowed: Set<number>): boolean {
  return proseNumbers(prose).some((n) => !allowed.has(n)); // digits AND spelled-out figures
}

class RecruitingWriter {
  constructor(private readonly client: LlmClient) {}

  async advise(facts: RecruitFacts[]): Promise<Record<string, RecruitDecision>> {
    const schema = {
      type: "object",
      properties: Object.fromEntries(
        facts.map((f) => [
          f.id,
          {
            type: "object",
            properties: {
              recommendation: { type: "string", enum: [...RECOMMENDATIONS] },
              why: { type: "string" },
            },
            required: ["recommendation", "why"],
            additionalProperties: false,
          },
        ]),
      ),
      required: facts.map((f) => f.id),
      additionalProperties: false,
    };

    return (await this.client.complete({
      system: SYSTEM,
      user: JSON.stringify({ recruits: facts }),
      schema,
      schemaName: "recruiting_calls",
      maxTokens: tokenBudget(facts.length),
    })) as Record<string, RecruitDecision>;
  }
}

/** Overlay the LLM's recommendation + why onto the board where valid; otherwise
 *  keep the engine's deterministic call. Returns the (possibly) revised recruits
 *  and whether any came from the LLM. */
export async function applyRecruitingAdvice(
  recruits: RecruitView[],
  groups: GroupContext[],
  client?: LlmClient,
): Promise<{ recruits: RecruitView[]; usingLlm: boolean }> {
  if (!client || recruits.length === 0) return { recruits, usingLlm: false };

  const facts = buildFacts(recruits, groups);
  let decisions: Record<string, RecruitDecision>;
  try {
    decisions = await new RecruitingWriter(client).advise(facts);
  } catch {
    return { recruits, usingLlm: false };
  }

  let usingLlm = false;
  const revised = recruits.map((r, i) => {
    const f = facts[i];
    const d = decisions[f.id];
    const okLabel = d && (RECOMMENDATIONS as readonly string[]).includes(d.recommendation);
    const okWhy = d && typeof d.why === "string" && d.why.trim().length > 0 && !inventsNumber(d.why, allowedNumbers(f));
    if (okLabel && okWhy) {
      usingLlm = true;
      return { ...r, recommendation: d.recommendation, reason: d.why.trim() };
    }
    return r; // deterministic fallback for this recruit
  });

  return { recruits: revised, usingLlm };
}
