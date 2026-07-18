import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL } from "./config.js";
import type { GmPlan } from "../analytics/gm-plan.js";
import type { RosterAnalysis } from "../analytics/engine.js";

// The AI GM voices the plan: Claude writes the reasoning for each section (and the
// opening thesis) from the engine's computed numbers — the split, the facility
// tier, the class shape, the hour weights are all fixed by the engine. Guardrail:
// any prose that cites a number not present anywhere in the plan is rejected and
// the deterministic prose is kept for that field. No key / API error → all
// deterministic.

const MAX_TOKENS = 2048;

const SECTIONS = ["thesis", "points", "facilities", "staff", "recruitingClass", "hours", "nil"] as const;
type Section = (typeof SECTIONS)[number];

const numbersIn = (s: string): number[] => (s.match(/\d+/g) ?? []).map(Number);

/** Every number the engine put in the plan — the only figures the prose may use. */
function allowedNumbers(plan: GmPlan): Set<number> {
  const set = new Set<number>([0, 1, 2, 3, 4, 5]);
  for (const n of numbersIn(JSON.stringify(plan))) set.add(n);
  return set;
}

const inventsNumber = (prose: string, allowed: Set<number>): boolean =>
  numbersIn(prose).some((n) => !allowed.has(n));

interface GmProse {
  thesis: string;
  points: string;
  facilities: string;
  staff: string;
  recruitingClass: string;
  hours: string;
  nil: string;
}

class ClaudeGm {
  constructor(private readonly client: Anthropic) {}

  async advise(plan: GmPlan, analysis: RosterAnalysis): Promise<Partial<GmProse>> {
    const props: Record<string, unknown> = {};
    for (const s of SECTIONS) props[s] = { type: "string" };
    const schema = { type: "object", properties: props, required: [...SECTIONS], additionalProperties: false };

    const system = [
      "You are the general manager of a college-football program, briefing the head coach on the season's operating plan.",
      "The analytics staff has ALREADY computed every number: the Dynasty Points split, facility tier and ceiling, support-staff slots, the recruiting-class shape (transfers vs high-school), the recruiting-hours weighting, and NIL posture. Your job is to explain the REASONING, not to change the numbers.",
      "Write one short, direct paragraph per section in a GM's voice — confident, specific, tied to this roster.",
      "Be STAGE-AWARE: the plan says which Dynasty calendar stage each move belongs to (support staff + equipment = preseason; recruiting NIL + hours = regular season; coordinators = bowl season; facility tier upgrades + transfers + roster NIL = end of season). Lead with what's actionable now and frame the rest as planning ahead.",
      "STRICT: use ONLY numbers that appear in the plan JSON. Never invent a point cost, rating, count, or percentage. Coach Points are a SEPARATE currency from Dynasty Points and only upgrade the user's own coach — never suggest spending Dynasty Points on coach abilities.",
      "'thesis' is a two-sentence overall read. The rest map to each plan section.",
    ].join("\n");

    const res = await this.client.messages.create({
      model: AI_MODEL,
      max_tokens: MAX_TOKENS,
      system,
      output_config: { format: { type: "json_schema", schema } },
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            team: analysis.team,
            stage: plan.stageLabel,
            groups: analysis.groups.map((g) => ({ group: g.group, status: g.status, plusTwo: g.windows.plusTwo, graduating: g.graduating })),
            plan,
          }),
        },
      ],
    } as Anthropic.MessageCreateParamsNonStreaming);

    const block = res.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") return {};
    return JSON.parse(block.text) as Partial<GmProse>;
  }
}

function overlay(plan: GmPlan, prose: Partial<GmProse>, allowed: Set<number>): { plan: GmPlan; used: boolean } {
  const ok = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && !inventsNumber(v, allowed);
  let used = false;
  const take = (field: Section, current: string): string => {
    const v = prose[field];
    if (ok(v)) { used = true; return v.trim(); }
    return current;
  };

  const next: GmPlan = {
    ...plan,
    verdict: { ...plan.verdict, thesis: take("thesis", plan.verdict.thesis) },
    points: { ...plan.points, prose: take("points", plan.points.prose) },
    facilities: { ...plan.facilities, prose: take("facilities", plan.facilities.prose) },
    staff: { ...plan.staff, prose: take("staff", plan.staff.prose) },
    recruitingClass: { ...plan.recruitingClass, prose: take("recruitingClass", plan.recruitingClass.prose) },
    hours: { ...plan.hours, prose: take("hours", plan.hours.prose) },
    nil: { ...plan.nil, prose: take("nil", plan.nil.prose) },
  };
  return { plan: next, used };
}

/** Overlay Claude's GM reasoning onto the computed plan where valid; keep the
 *  deterministic prose otherwise. */
export async function applyGmAdvice(
  plan: GmPlan,
  analysis: RosterAnalysis,
  client?: Anthropic,
): Promise<{ plan: GmPlan; usingLlm: boolean }> {
  if (!client) return { plan, usingLlm: false };
  try {
    const prose = await new ClaudeGm(client).advise(plan, analysis);
    const { plan: next, used } = overlay(plan, prose, allowedNumbers(plan));
    return { plan: next, usingLlm: used };
  } catch {
    return { plan, usingLlm: false };
  }
}
