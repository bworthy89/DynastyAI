import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { treeForArchetype, nextTierCost, treesForPhase, type CatalogTree } from "./coach-catalog.js";
import type { GroupKey } from "./config.js";

// The Coach Point advisor. Coach Points are a SEPARATE currency from Dynasty
// Points and upgrade ONLY the user's own head coach's talent tree — so this reads
// exactly one coach (Team.HeadCoach) and its live unlock state. The user moves
// between programs across a dynasty; the coach (and their unlocked talents) travel
// with them, so this is stateless — it reads the CURRENT coach + program each time
// and tunes the recommendation to where the user is coaching now.

const TEAM_UID = 3359508968;
const ARRAY_SLOTS = Array.from({ length: 13 }, (_, i) => `TalentSubTreeStatus${i}`);
const TALENT_FIELDS = Array.from({ length: 33 }, (_, i) => `TalentStatus${i}`);
const NODE = new Set(["Locked", "NotOwned", "Purchasable", "Owned"]);

/** Points to have banked before it's worth starting (unlocking) a fresh tree
 *  rather than deepening one you're already in. */
const UNLOCK_MIN = 3;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

export interface CoachTree {
  index: number;
  unlocked: boolean; // false = still Locked (would cost points to unlock)
  purchasable: number; // nodes buyable right now
  owned: number; // nodes already bought
  pointsSpent: number;
}

export interface CoachAdvice {
  present: boolean;
  isUser: boolean; // the head coach is user-controlled
  name: string;
  archetype: string; // DominantArchetype (the coach's identity)
  specialty: string; // COACH_SPECIALTY
  level: number;
  prestige: string; // CoachPrestige (e.g. "Cminus")
  points: number; // CoachPoints available to spend
  newToProgram: boolean; // just took this job (talents carry over)
  program: string; // the program the user is coaching at now
  trees: CoachTree[];
  unlockedTrees: number;
  lockedTrees: number;
  totalPurchasable: number; // buyable talents across unlocked trees (next spends)
  totalSpent: number;
  // --- catalog-grounded (the tree/node names & costs aren't in the save) ---------
  activeTreeKey?: string; // the coach's archetype tree (slot 0 = DominantArchetype)
  activeTreeName?: string;
  activeTierCost?: number; // real CP cost of a tier in the active tree (entry tier)
  activeTreeFlat?: boolean; // single-tier perk tree (cost is "each", not "per tier")
  focus?: GroupKey[]; // the roster's weakest position groups (worst first)
  focusBranches?: string[]; // those groups mapped to the active tree's branches
  unlockName?: string; // best phase-fit tree to build toward unlocking
  unlockReq?: string;
  unlockCategory?: string;
  recommendation: string; // deterministic call; the AI layer may re-voice it
}

const ABSENT: CoachAdvice = {
  present: false, isUser: false, name: "", archetype: "", specialty: "", level: 0, prestige: "",
  points: 0, newToProgram: false, program: "", trees: [], unlockedTrees: 0, lockedTrees: 0,
  totalPurchasable: 0, totalSpent: 0, recommendation: "",
};

// The roster's position groups map onto the catalog's eight position branches.
const GROUP_TO_BRANCH: Record<GroupKey, string> = {
  QB: "Passing Game (QB)", RB: "Running Game (RB)", WR: "Receiving Game (WR/TE)",
  TE: "Receiving Game (WR/TE)", OL: "Blocking (OL)", DL: "Defensive Line (DL)",
  LB: "Linebackers (LB)", CB: "Secondary (DB)", S: "Secondary (DB)", ST: "Specialists (K/P)",
};

/** Map the weakest groups onto the active tree's branches (position trees only) —
 *  so "your DL is thin" becomes "buy in the Defensive Line (DL) branch". */
function focusBranchesFor(tree: CatalogTree | null, focus: GroupKey[]): string[] {
  if (!tree || tree.shape !== "position") return [];
  const out: string[] = [];
  for (const g of focus) {
    const branch = GROUP_TO_BRANCH[g];
    if (tree.branches.includes(branch) && !out.includes(branch)) out.push(branch);
  }
  return out.slice(0, 2);
}

/** Summarize one sub-tree's status record into unlock/owned/purchasable counts. */
export function summarizeTree(row: Row, index: number): CoachTree {
  const vals = TALENT_FIELDS.map((f) => str(row[f])).filter((v) => NODE.has(v));
  const locked = vals.length > 0 && vals.every((v) => v === "Locked");
  return {
    index,
    unlocked: vals.length > 0 && !locked,
    purchasable: vals.filter((v) => v === "Purchasable").length,
    owned: vals.filter((v) => v === "Owned").length,
    pointsSpent: num(row["CoachPointsSpent"]),
  };
}

/** The deterministic next-move call, tuned to the roster/program phase. Reads
 *  ONLY the current unlock state: spend on purchasable talents you already have
 *  access to; recommend unlocking a new tree ONLY with enough points and no
 *  purchasable talents queued. */
export function recommendCoach(a: CoachAdvice, phase: string): string {
  if (a.points <= 0) {
    return "No coach points to spend yet — win games and hit your AD goals, and they'll bank here.";
  }
  const pts = `${a.points} point${a.points === 1 ? "" : "s"}`;
  const goal =
    phase === "rebuild" ? "to close the talent gap"
      : phase === "contender" ? "to win now"
        : "where your roster is thinnest";
  const tree = a.activeTreeName || "your unlocked tree";
  const cost =
    a.activeTierCost != null ? (a.activeTreeFlat ? ` (${a.activeTierCost} CP each)` : ` (from ${a.activeTierCost} CP per tier)`) : "";

  if (a.totalPurchasable > 0) {
    const open = `${a.totalPurchasable} open`;
    if (a.focusBranches && a.focusBranches.length) {
      const bs = a.focusBranches.join(" and ");
      const noun = a.focusBranches.length === 1 ? "branch" : "branches";
      return `Spend your ${pts} in the ${tree} tree — target your ${bs} ${noun}, your thinnest groups${cost}. ${open}.`;
    }
    return `Spend your ${pts} on the ${open} talent${a.totalPurchasable === 1 ? "" : "s"} in the ${tree} tree${cost} — ${goal}.`;
  }
  if (a.lockedTrees > 0 && a.points >= UNLOCK_MIN && a.unlockName) {
    const req = a.unlockReq ? ` (${a.unlockReq})` : "";
    const fit = a.unlockCategory ? `; its ${a.unlockCategory} focus fits ${a.program}'s ${phase}` : "";
    // The save exposes only how MANY trees are unlocked, not which — so with more
    // than the active tree unlocked, we can't be sure the suggested tree isn't
    // already owned. Hedge rather than confidently tell them to unlock it again.
    const hedge = a.unlockedTrees > 1 ? ", if you haven't unlocked it already" : "";
    return `Nothing's queued in your ${tree} tree — with ${pts}, build toward unlocking ${a.unlockName}${req}${fit}${hedge}.`;
  }
  if (a.lockedTrees > 0 && a.points >= UNLOCK_MIN) {
    return `Your unlocked trees have nothing queued; with ${pts} you can unlock a new tree that fits ${a.program} — ${goal}.`;
  }
  return `Bank your ${pts} until a talent that fits ${a.program} opens up — you don't have enough to justify starting a new tree yet.`;
}

/** Read the user's head coach and its talent-tree state, and produce the
 *  Coach-Point recommendation for the current program + roster phase. */
export function analyzeCoach(
  provider: RecordProvider,
  ctx: { program: string; phase: string; focus?: GroupKey[] },
): CoachAdvice {
  let teamRow: Row;
  try {
    teamRow = findUserTeamRow(provider.records(TEAM_UID));
  } catch {
    return ABSENT;
  }
  const coach = provider.refRecord(teamRow["HeadCoach"]);
  if (!coach) return ABSENT;

  const trees: CoachTree[] = [];
  const active = provider.refRecord(coach["ActiveTalentTree"]);
  const list = active ? provider.refRecord(active["TalentSubTreeStatusList"]) : null;
  if (list) {
    for (const slot of ARRAY_SLOTS) {
      const rec = provider.refRecord(list[slot]);
      if (!rec) continue;
      const t = summarizeTree(rec, trees.length);
      // Only count real sub-trees (a slot with actual node statuses).
      if (t.unlocked || t.purchasable > 0 || t.owned > 0 || t.pointsSpent > 0 || hasNodes(rec)) trees.push(t);
    }
  }

  const archetype = str(coach["DominantArchetype"]);
  const activeTree = treeForArchetype(archetype);
  const focus = ctx.focus ?? [];
  // Best phase-fit tree to build toward (excluding the one already active).
  const unlockPick = treesForPhase(ctx.phase).find((t) => t.key !== activeTree?.key) ?? null;

  const advice: CoachAdvice = {
    present: true,
    isUser: coach["IsUserControlled"] === true || str(coach["IsUserControlled"]) === "true",
    name: str(coach["Name"]) || [str(coach["FirstName"]), str(coach["LastName"])].filter(Boolean).join(" "),
    archetype,
    specialty: str(coach["COACH_SPECIALTY"]),
    level: num(coach["Level"]),
    prestige: str(coach["CoachPrestige"]),
    points: num(coach["CoachPoints"]),
    newToProgram: num(coach["SeasonsWithTeam"]) === 0,
    program: ctx.program,
    trees,
    unlockedTrees: trees.filter((t) => t.unlocked).length,
    lockedTrees: trees.filter((t) => !t.unlocked).length,
    totalPurchasable: trees.reduce((s, t) => s + t.purchasable, 0),
    totalSpent: trees.reduce((s, t) => s + t.pointsSpent, 0),
    activeTreeKey: activeTree?.key,
    activeTreeName: activeTree?.name,
    activeTierCost: activeTree ? nextTierCost(activeTree, 0) : undefined,
    activeTreeFlat: activeTree ? activeTree.maxTier === 1 : undefined,
    focus,
    focusBranches: focusBranchesFor(activeTree, focus),
    unlockName: unlockPick?.name,
    unlockReq: unlockPick?.unlock || undefined,
    unlockCategory: unlockPick?.category,
    recommendation: "",
  };
  advice.recommendation = recommendCoach(advice, ctx.phase);
  return advice;
}

function hasNodes(row: Row): boolean {
  return TALENT_FIELDS.some((f) => NODE.has(str(row[f])));
}
