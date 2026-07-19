import type { LlmClient } from "./llm.js";
import type { GmPlan } from "../analytics/gm-plan.js";
import type { RosterAnalysis } from "../analytics/engine.js";

// The AI GM voices the plan: the LLM writes the reasoning for each section (and the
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

class GmWriter {
  constructor(private readonly client: LlmClient) {}

  async advise(plan: GmPlan, analysis: RosterAnalysis): Promise<Partial<GmProse>> {
    const props: Record<string, unknown> = {};
    for (const s of SECTIONS) props[s] = { type: "string" };
    const schema = { type: "object", properties: props, required: [...SECTIONS], additionalProperties: false };

    const system = [
      "You are the general manager of a college-football program, briefing the head coach on the season's operating plan.",
      "The analytics staff has ALREADY computed every number: the Dynasty Points split, facility tier and ceiling, support-staff slots, the recruiting-class shape (transfers vs high-school), the recruiting-hours allocation, and NIL posture. Your job is to explain the REASONING, not to change the numbers.",
      "RECRUITING HOURS: hours are spent on DISCRETE actions, never a fractional amount. Two phases: INFLUENCE actions (Social Media 5h, DM 10h, Friends & Family 25h, Send the House 50h) are available from the start; PITCHES (Soft Sell 20h, Hard Sell 40h) UNLOCK ONLY once a recruit narrows to his Top 5 — do NOT tell the coach to Soft/Hard Sell a recruit whose row is `pitchesLocked` (still Top 10). The engine already respects this: each row's `recommendLabel`/`recommendHours` is the next action chosen ONLY from what's currently available at that recruit's stage (`stageLabel`), with heavy actions on the winnable, high-value races and comfortable leaders on 'maintain'. `hours.allocatedTotal` is committed board-wide (with per-row `allocated`/`activeActions`); `hours.recommendTotal` is this week's recommendations. Voice the recommended actions as given; never invent an action a recruit can't take yet.",
      "NIL: one Dynasty-Points budget funds two sides — Recruiting NIL (land players, spent in-season) and Roster NIL (keep players, spent at End-of-Season) — and you rarely max both. The plan's `nil.phase` (rebuild/ascending/contender) sets `nil.tilt`: a rebuild tilts to Recruiting NIL, a contender to Roster NIL, ascending splits. Honor that tilt. Offers run 0–200% of a prospect's expected amount; going above expected permanently raises that player's floor, so treat overpays as multi-year commitments, not one-offs.",
      "Write one short, direct paragraph per section in a GM's voice — confident, specific, tied to this roster.",
      "Be STAGE-AWARE: the plan says which Dynasty calendar stage each move belongs to (support staff + equipment = preseason; recruiting NIL + hours = regular season; coordinators = bowl season; facility tier upgrades + transfers + roster NIL = end of season). Lead with what's actionable now and frame the rest as planning ahead.",
      "STRICT: use ONLY numbers that appear in the plan JSON. Never invent a point cost, rating, count, or percentage. Coach Points are a SEPARATE currency from Dynasty Points and only upgrade the user's own coach — never suggest spending Dynasty Points on coach abilities.",
      "'thesis' is a two-sentence overall read. The rest map to each plan section.",
    ].join("\n");

    return (await this.client.complete({
      system,
      user: JSON.stringify({
        team: analysis.team,
        stage: plan.stageLabel,
        groups: analysis.groups.map((g) => ({ group: g.group, status: g.status, plusTwo: g.windows.plusTwo, graduating: g.graduating })),
        plan,
      }),
      schema,
      schemaName: "gm_plan",
      maxTokens: MAX_TOKENS,
    })) as Partial<GmProse>;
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

/** Overlay the LLM's GM reasoning onto the computed plan where valid; keep the
 *  deterministic prose otherwise. */
export async function applyGmAdvice(
  plan: GmPlan,
  analysis: RosterAnalysis,
  client?: LlmClient,
): Promise<{ plan: GmPlan; usingLlm: boolean }> {
  if (!client) return { plan, usingLlm: false };
  try {
    const prose = await new GmWriter(client).advise(plan, analysis);
    const { plan: next, used } = overlay(plan, prose, allowedNumbers(plan));
    return { plan: next, usingLlm: used };
  } catch {
    return { plan, usingLlm: false };
  }
}
