import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { GROUP_NAMES, type GroupKey, type Status } from "./config.js";
import type { RosterAnalysis } from "./engine.js";
import type { RecruitingBoard } from "./recruiting.js";
import {
  FACILITY_TIERS,
  MAX_SUPPORT_STAFF,
  EFFECTS,
  IMMEDIATE_NEED,
  HOURS_WINNABILITY_FLOOR,
  classifyStage,
  type EffectKey,
  type StageKey,
} from "./gm-config.js";

const TEAM_UID = 3359508968;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

// ── Public shape ────────────────────────────────────────────────────────────

export interface GmCoach {
  role: "OC" | "DC" | "ST";
  name: string;
  specialty: string;
  archetype: string;
  prestige: number;
  yearsLeft: number;
}

export interface GmEffectPriority {
  key: EffectKey;
  label: string;
  kind: "staff" | "equipment";
  why: string;
}

export interface GmClassSlot {
  group: string; // human group name
  status: Status;
  count: number; // suggested signees at this position
}

export interface GmHourAllocation {
  name: string;
  position: string;
  priority: number;
  winPct: number;
  hours: number;
}

export interface GmPlan {
  stageKey: StageKey;
  stageLabel: string;

  verdict: {
    budget: number;
    remaining: number;
    grade: string;
    tierName: string;
    ceiling: string;
    prestige: number;
    thesis: string;
  };

  points: {
    remaining: number;
    lines: { key: string; label: string; pct: number; points: number; reason: string }[];
    prose: string;
  };

  facilities: {
    level: number;
    tierName: string;
    ceiling: string;
    slots: number;
    maintenanceReserve: number;
    pendingUpgrade: string;
    canUpgrade: boolean;
    nextTier: string;
    nextCeiling: string;
    effectPriorities: GmEffectPriority[];
    prose: string;
  };

  staff: {
    coordinators: GmCoach[];
    supportSlots: number;
    supportFilled: number;
    supportPriorities: GmEffectPriority[];
    coachName: string;
    coachArchetype: string;
    prose: string;
  };

  recruitingClass: {
    transfers: GmClassSlot[]; // immediate-need positions → transfers
    hsRecruits: GmClassSlot[]; // future-hole positions → high-school recruits
    totalTransfers: number;
    totalHs: number;
    prose: string;
  };

  hours: {
    total: number;
    assigned: number;
    allocations: GmHourAllocation[];
    prose: string;
  };

  nil: {
    rosterSpent: number;
    recruitSpent: number;
    recruitStrategy: string;
    rosterStrategy: string;
    prose: string;
  };
}

// ── Engine ──────────────────────────────────────────────────────────────────

function facilityTier(level: number) {
  return FACILITY_TIERS.find((t) => t.level === level) ?? FACILITY_TIERS[0];
}

/** Rank the support-staff / equipment effects by how much this roster + budget
 *  would benefit, so the GM leads with the highest-value upgrade to pursue. */
function rankEffects(analysis: RosterAnalysis, remaining: number, rosterNilSpent: number, boardSize: number): GmEffectPriority[] {
  const underclass = analysis.groups.reduce(
    (n, g) => n + g.players.filter((p) => p.schoolYear !== "Senior").length,
    0,
  );
  const developing = analysis.groups.reduce((n, g) => n + g.devTalentReturning, 0);
  const futureHoles = analysis.groups.filter((g) => IMMEDIATE_NEED.has(g.windows.plusTwo)).length;

  const score: Record<EffectKey, { s: number; why: string }> = {
    offseasonProgression: {
      s: developing * 3 + (underclass > 45 ? 20 : 0),
      why: `${developing} developing underclassmen would progress faster`,
    },
    recruitingHours: {
      s: boardSize * 4 + futureHoles * 6,
      why: `a ${boardSize}-recruit board and ${futureHoles} future holes need hours spread wide`,
    },
    reduceNilDemands: {
      s: rosterNilSpent > 1000 ? 30 : rosterNilSpent / 40,
      why: `you already commit ${rosterNilSpent} points to roster NIL`,
    },
    programPoints: {
      s: remaining < 1500 ? 26 : 8,
      why: remaining < 1500 ? `budget is tight (${remaining} left) — fundraising compounds` : "grows next year's budget",
    },
    reduceInjury: {
      s: 14,
      why: "keeps starters healthy through the season",
    },
  };

  return EFFECTS.map((e) => ({ key: e.key, label: e.label, kind: e.kind, why: score[e.key].why, _s: score[e.key].s }))
    .sort((a, b) => b._s - a._s)
    .map(({ key, label, kind, why }) => ({ key, label, kind, why }));
}

function resolveCoaches(provider: RecordProvider, teamRow: Row): GmCoach[] {
  const roles: { role: GmCoach["role"]; field: string }[] = [
    { role: "OC", field: "OffensiveCoordinator" },
    { role: "DC", field: "DefensiveCoordinator" },
    { role: "ST", field: "SpecialTeamsCoach" },
  ];
  const out: GmCoach[] = [];
  for (const { role, field } of roles) {
    const c = provider.refRecord(teamRow[field]);
    if (!c) continue;
    const name = str(c["Name"]) || [str(c["FirstName"]), str(c["LastName"])].filter(Boolean).join(" ");
    if (!name || str(c["DominantArchetype"]) === "Invalid_") continue; // empty ST slot
    out.push({
      role,
      name,
      specialty: str(c["SpecialtyType"]),
      archetype: str(c["DominantArchetype"]),
      prestige: num(c["CoachPrestigeScore"]),
      yearsLeft: num(c["ContractYearsRemaining"]),
    });
  }
  return out;
}

function userCoachName(provider: RecordProvider, teamRow: Row): { name: string; archetype: string } {
  const c = provider.refRecord(teamRow["HeadCoach"]);
  if (!c) return { name: "your coach", archetype: "" };
  const name = str(c["Name"]) || [str(c["FirstName"]), str(c["LastName"])].filter(Boolean).join(" ") || "your coach";
  return { name, archetype: str(c["DominantArchetype"]) };
}

/** Distribute the weekly recruiting-hours budget across the board, weighting by
 *  priority and tilting toward winnable races. Rounded to tens, summing to total. */
function allocateHours(board: RecruitingBoard): GmHourAllocation[] {
  const total = board.hoursTotal;
  const recruits = board.recruits;
  if (total <= 0 || recruits.length === 0) return [];

  const weights = recruits.map((r) => r.priority * (HOURS_WINNABILITY_FLOOR + (1 - HOURS_WINNABILITY_FLOOR) * (r.winPct / 100)));
  const wsum = weights.reduce((s, w) => s + w, 0) || 1;

  const raw = weights.map((w) => (w / wsum) * total);
  const rounded = raw.map((h) => Math.max(0, Math.round(h / 10) * 10));
  // Fix rounding drift so the plan sums to the real budget.
  let drift = total - rounded.reduce((s, h) => s + h, 0);
  for (let i = 0; drift !== 0 && i < rounded.length; i++) {
    const step = drift > 0 ? 10 : -10;
    if (rounded[i] + step >= 0) { rounded[i] += step; drift -= step; }
  }

  return recruits.map((r, i) => ({
    name: r.name,
    position: r.position,
    priority: r.priority,
    winPct: r.winPct,
    hours: rounded[i],
  }));
}

/** Split the recruiting class into immediate-need transfers and future-hole HS
 *  recruits, grounded in the roster health projection. */
function classPlan(analysis: RosterAnalysis): Pick<GmPlan["recruitingClass"], "transfers" | "hsRecruits" | "totalTransfers" | "totalHs"> {
  const transfers: GmClassSlot[] = [];
  const hsRecruits: GmClassSlot[] = [];
  for (const g of analysis.groups) {
    const name = GROUP_NAMES[g.group as GroupKey] ?? g.group;
    if (IMMEDIATE_NEED.has(g.status)) {
      transfers.push({ group: name, status: g.status, count: 1 }); // one plug-and-play transfer per thin spot now
    }
    if (IMMEDIATE_NEED.has(g.windows.plusTwo)) {
      hsRecruits.push({ group: name, status: g.windows.plusTwo, count: g.windows.plusTwo === "Critical" ? 2 : 1 });
    }
  }
  return {
    transfers,
    hsRecruits,
    totalTransfers: transfers.reduce((n, t) => n + t.count, 0),
    totalHs: hsRecruits.reduce((n, t) => n + t.count, 0),
  };
}

/** Compute the full GM plan deterministically from the save. Prose fields are
 *  left as deterministic defaults here; the AI GM layer overlays richer prose. */
export function buildGmPlan(provider: RecordProvider, analysis: RosterAnalysis, board: RecruitingBoard): GmPlan {
  const teamRow = findUserTeamRow(provider.records(TEAM_UID));

  const budget = num(teamRow["ProgramPointBudget"]);
  const remaining = num(teamRow["RemainingProgramPoints"]);
  const grade = str(teamRow["ProgramPointsBudgetGrade"]) || "—";
  const prestige = num(teamRow["TeamPrestige"]);
  const level = num(teamRow["FacilitiesLevel"]) || 1;
  const tier = facilityTier(level);
  const nextTier = facilityTier(Math.min(5, level + 1));
  const maintenance = num(teamRow["FacilitiesRenewalCostReserved"]);
  const pending = str(teamRow["PendingFacilityUpgrade"]);
  const rosterNilSpent = num(teamRow["NILProgramPointsSpent"]);
  const recruitNilSpent = num(teamRow["RecruitProgramPointsSpent"]);

  const stageKey = classifyStage(analysis.stage);
  const effects = rankEffects(analysis, remaining, rosterNilSpent, board.onBoard);

  // Dynasty Points → point amounts from the blueprint %s on the remaining budget.
  const lines = analysis.blueprint.lines.map((l) => ({
    key: l.key,
    label: l.label,
    pct: l.pct,
    points: Math.round((l.pct / 100) * remaining),
    reason: l.reason,
  }));

  const cls = classPlan(analysis);
  const allocations = allocateHours(board);
  const coaches = resolveCoaches(provider, teamRow);
  const coach = userCoachName(provider, teamRow);
  const supportSlots = Math.min(prestige, MAX_SUPPORT_STAFF);

  const topLine = lines.find((l) => l.key === analysis.blueprint.topLineKey) ?? lines[0];
  const thesis = `${grade}-grade budget with ${remaining.toLocaleString()} points to deploy; ${tier.name} (${tier.ceiling} ceiling). Lead with ${topLine?.label ?? "your top line"}.`;

  return {
    stageKey,
    stageLabel: analysis.stage,

    verdict: { budget, remaining, grade, tierName: tier.name, ceiling: tier.ceiling, prestige, thesis },

    points: {
      remaining,
      lines,
      prose: `Split your ${remaining.toLocaleString()} remaining points ${lines.map((l) => `${l.pct}% ${l.label}`).join(", ")}.`,
    },

    facilities: {
      level,
      tierName: tier.name,
      ceiling: tier.ceiling,
      slots: tier.slots,
      maintenanceReserve: maintenance,
      pendingUpgrade: pending,
      canUpgrade: level < 5,
      nextTier: nextTier.name,
      nextCeiling: nextTier.ceiling,
      effectPriorities: effects.filter((e) => e.kind === "equipment").concat(effects.filter((e) => e.kind === "staff")).slice(0, 3),
      prose:
        level < 5
          ? `You're at ${tier.name} (${tier.ceiling} ceiling), ${tier.slots} equipment slots, ${maintenance} reserved for upkeep. Upgrading to ${nextTier.name} at End-of-Season lifts your ceiling to ${nextCeilingText(nextTier.ceiling)}.`
          : `You're at the top tier (${tier.name}, ${tier.ceiling} ceiling) — hold it and spend equipment slots on the highest-value effects.`,
    },

    staff: {
      coordinators: coaches,
      supportSlots,
      supportFilled: 0,
      supportPriorities: effects.filter((e) => e.kind === "staff").slice(0, 3),
      coachName: coach.name,
      coachArchetype: coach.archetype,
      prose: `You have ${supportSlots} support-staff slots. Your coordinators: ${coaches.map((c) => `${c.name} (${c.role}, ${c.yearsLeft}yr left)`).join(", ") || "none set"}.`,
    },

    recruitingClass: {
      ...cls,
      prose: `Target ~${cls.totalTransfers} transfers for immediate holes and ~${cls.totalHs} high-school recruits for the two-year outlook.`,
    },

    hours: {
      total: board.hoursTotal,
      assigned: board.hoursAssigned,
      allocations,
      prose:
        allocations.length > 0
          ? `Concentrate your ${board.hoursTotal} weekly hours on the highest-priority winnable targets.`
          : `Your ${board.hoursTotal} weekly hours aren't assigned yet — load your board and weight the top targets.`,
    },

    nil: {
      rosterSpent: rosterNilSpent,
      recruitSpent: recruitNilSpent,
      recruitStrategy:
        "During the season, offer near each prospect's expectation — going above it permanently raises their floor, so save the overpays for must-win targets.",
      rosterStrategy: `At End-of-Season, spend Roster NIL on your highest departure-risk starters (you currently commit ${rosterNilSpent.toLocaleString()} points).`,
      prose: `Recruit NIL wins prospects in-cycle; Roster NIL (currently ${rosterNilSpent.toLocaleString()} pts) retains starters at End-of-Season.`,
    },
  };
}

function nextCeilingText(ceiling: string): string {
  return `the ${ceiling} range`;
}
