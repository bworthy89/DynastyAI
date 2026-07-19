import type { Player } from "../domain/types.js";
import type { ProgramResources } from "../domain/program.js";
import type { Status } from "./config.js";
import { RETENTION_OVR, MIN_LINE_PCT, FACILITIES, ROSTER_NIL, RECRUITS_NIL, STAFF } from "./blueprint-config.js";

export type LineKey = "facilities" | "rosterNil" | "recruitsNil" | "staff";

export interface BlueprintLine {
  key: LineKey;
  label: string;
  pct: number; // integer; lines sum to 100
  points: number; // exact Dynasty Points for this line; lines sum to `remaining`
  score: number; // raw 0..100 value score
  reason: string;
}

export interface Blueprint {
  budget: number;
  remaining: number;
  spent: number;
  lines: BlueprintLine[]; // sorted by pct desc
  topLineKey: LineKey; // biggest marginal gain (highest raw score)
  allocationCall: string; // concrete "put X into Y" statement (LLM may re-voice it)
  note: string;
}

/** Split `remaining` into per-line point amounts from the whole-% split, using
 *  largest-remainder rounding so the parts sum to `remaining` exactly. */
export function allocatePoints(pcts: number[], remaining: number): number[] {
  const rem = Math.max(0, Math.round(remaining));
  const raw = pcts.map((p) => (p / 100) * rem);
  const out = raw.map((r) => Math.floor(r));
  let leftover = rem - out.reduce((s, f) => s + f, 0);
  const byFrac = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; leftover > 0 && k < byFrac.length; k++, leftover--) out[byFrac[k].i] += 1;
  return out;
}

/** A group is "in need" if it's thin/critical now or projected there within two years. */
const STATUS_RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };
const inNeed = (g: GroupSignal): boolean =>
  STATUS_RANK[g.status] <= STATUS_RANK.Thin || STATUS_RANK[g.windows.plusTwo] <= STATUS_RANK.Thin;

const clamp100 = (n: number): number => Math.max(0, Math.min(100, n));

interface GroupSignal {
  status: Status;
  windows: { plusTwo: Status };
  devTalentReturning: number;
}

const LABELS: Record<LineKey, string> = {
  facilities: "Facilities",
  rosterNil: "Roster NIL",
  recruitsNil: "Recruits NIL",
  staff: "Staff",
};

export function computeBlueprint(
  resources: ProgramResources,
  groups: GroupSignal[],
  roster: Player[],
): Blueprint {
  const rosterSize = Math.max(1, roster.length);

  // --- Signals -------------------------------------------------------------
  const youthShare = roster.filter((p) => p.schoolYear === "Freshman" || p.schoolYear === "Sophomore").length / rosterSize;
  const devTalent = groups.reduce((s, g) => s + g.devTalentReturning, 0);
  const valuableReturners = roster.filter((p) => p.overall >= RETENTION_OVR && p.schoolYear !== "Senior").length;
  const needGroups = groups.filter(inNeed).length;
  const coordSpend = resources.coordinatorBudgets.headCoach + resources.coordinatorBudgets.oc + resources.coordinatorBudgets.dc;

  // --- Raw value scores (0..100) ------------------------------------------
  const facilities = clamp100(FACILITIES.youthWeight * youthShare + FACILITIES.devTalentWeight * devTalent);
  const rosterNil = clamp100(ROSTER_NIL.perValuableReturner * valuableReturners);
  const recruitsNil = clamp100(RECRUITS_NIL.perNeedGroup * needGroups);
  const staff = clamp100(
    STAFF.base +
      STAFF.fromRecruiting * recruitsNil +
      STAFF.fromNil * rosterNil -
      STAFF.coordDamperPer100 * (coordSpend / 100),
  );

  const scores: Record<LineKey, number> = { facilities, rosterNil, recruitsNil, staff };
  const reasons: Record<LineKey, string> = {
    facilities:
      youthShare >= 0.5
        ? `young roster (${Math.round(youthShare * 100)}% underclassmen) with ${devTalent} developing players`
        : `${devTalent} developing players to grow`,
    rosterNil: `${valuableReturners} valuable returners worth keeping (transfer risk posts mid-season)`,
    recruitsNil:
      needGroups > 0
        ? `${needGroups} position groups project thin — needs to fill on the board`
        : `roster is well-stocked; few open needs`,
    staff:
      coordSpend >= 400
        ? `coordinators already well funded; smaller marginal gain`
        : `adds recruiting hours and eases NIL demands`,
  };

  // --- Normalize to a whole-% split with a floor --------------------------
  const pcts = normalize(scores);

  const lines: BlueprintLine[] = (Object.keys(scores) as LineKey[])
    .map((key) => ({ key, label: LABELS[key], pct: pcts[key], points: 0, score: Math.round(scores[key]), reason: reasons[key] }))
    .sort((a, b) => b.pct - a.pct || b.score - a.score);

  // Exact point amounts that sum to the remaining budget.
  const pts = allocatePoints(lines.map((l) => l.pct), resources.remaining);
  lines.forEach((l, i) => (l.points = pts[i]));

  const topLineKey = (Object.keys(scores) as LineKey[]).reduce((a, b) => (scores[a] >= scores[b] ? a : b));
  const topLabel = LABELS[topLineKey];

  // Clamp for display so the header can't read a negative "budget to deploy" while
  // allocatePoints (which floors at 0) shows every line at 0 — keep them consistent.
  const remaining = Math.max(0, resources.remaining);
  return {
    budget: resources.budget,
    remaining,
    spent: resources.budget - remaining,
    lines,
    topLineKey,
    allocationCall: `Allocate ${lines.map((l) => `${l.points.toLocaleString()} to ${l.label}`).join(", ")} — lead with ${topLabel}, your biggest marginal gain.`,
    note: "A reasoned starting point — EA hasn't published exact point costs, so treat the split as guidance, not a formula.",
  };
}

/** Turn raw scores into integer percentages that sum to 100, with a per-line
 *  floor for any line whose score is above zero. */
function normalize(scores: Record<LineKey, number>): Record<LineKey, number> {
  const keys = Object.keys(scores) as LineKey[];
  const total = keys.reduce((s, k) => s + scores[k], 0);
  if (total <= 0) {
    // No signal at all — split evenly.
    const even = Math.floor(100 / keys.length);
    const out = Object.fromEntries(keys.map((k) => [k, even])) as Record<LineKey, number>;
    out[keys[0]] += 100 - even * keys.length;
    return out;
  }

  const raw = keys.map((k) => ({ k, pct: (scores[k] / total) * 100 }));
  // Apply floor to nonzero lines, then re-scale the remainder proportionally.
  const floored = raw.map((r) => ({ ...r, pct: scores[r.k] > 0 ? Math.max(MIN_LINE_PCT, r.pct) : 0 }));
  const flooredTotal = floored.reduce((s, r) => s + r.pct, 0);
  const scaled = floored.map((r) => ({ k: r.k, pct: (r.pct / flooredTotal) * 100 }));

  // Largest-remainder rounding so integers sum to exactly 100.
  const withFloor = scaled.map((r) => ({ k: r.k, floor: Math.floor(r.pct), frac: r.pct - Math.floor(r.pct) }));
  let used = withFloor.reduce((s, r) => s + r.floor, 0);
  const out = Object.fromEntries(withFloor.map((r) => [r.k, r.floor])) as Record<LineKey, number>;
  withFloor
    .sort((a, b) => b.frac - a.frac)
    .forEach((r) => {
      if (used < 100) {
        out[r.k] += 1;
        used += 1;
      }
    });
  return out;
}
