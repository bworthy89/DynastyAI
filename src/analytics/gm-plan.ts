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
  TRANSFER_FLOOR,
  TRANSFER_CAP,
  NIL_CONTENDER_OVR,
  classifyStage,
  type EffectKey,
  type StageKey,
} from "./gm-config.js";
import type { RecruitView, NilTag, Momentum } from "./recruiting.js";
import { budgetEnvelope, splitRecruitNil, type ChannelDemand } from "./recruiting-budget.js";
import { PROSPECT_CAP, ACTIONS, ACTION_LABELS, type RecruitAction } from "./recruiting-actions-config.js";
import { nextAction, type RecruitHoursCtx } from "./recruiting-hours.js";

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
  reason: string; // why this group is targeted (need / attrition / upgrade)
}

export interface GmHourAllocation {
  name: string;
  position: string;
  priority: number;
  winPct: number;
  rank: number; // the user's position among the prospect's schools (1 = leading; 0 = unknown)
  rankSize: number; // schools in the race (rivals + you)
  trend: Momentum; // week-over-week influence momentum (gaining / sliding / flat)
  locked: boolean; // signed / hard-commit / locked — hours do nothing here
  stageLabel: string; // funnel stage ("Top 10" / "Top 5" / …)
  pitchesLocked: boolean; // contestable but not yet Top 5 — Soft/Hard Sell unavailable
  allocated: number; // hours ALREADY committed to this prospect (real, from the save)
  activeActions: string[]; // the discrete actions already on him (e.g. "Friends & Family 25h", "Visit · off-cap")
  recommendLabel: string; // the recommended NEXT action ("" = hold / maintain)
  recommendHours: number; // that action's fixed hour cost (0 when none)
  recommendNote: string; // why (locked / maintain / lost cause) when there's no action
  nilAmount: number; // suggested NIL offer this cycle (0 when hold/none)
  nilTag: NilTag; // ask / push / hold / none
  cumulativeHours?: number; // total hours invested across the cycle (from persisted memory)
  influence?: number; // the user's current influence (for week-over-week memory)
  influenceDelta?: number; // influence change since last stored week (persisted memory)
}

/** The recruiting plan. Hours are spent on discrete ACTIONS (Social Media 5h,
 *  Friends & Family 25h, Hard Sell 40h, Send the House 50h, Visit …), so this
 *  shows what's already committed per prospect and recommends the next action —
 *  never a fractional hour figure. */
export interface GmHoursPlan {
  cap: number; // per-prospect weekly cap
  pool: number; // the weekly hour budget (RecruitingHoursTotal)
  assigned: number; // board-level hours reported assigned in-game (context)
  stickyCommitted: number; // Σ sticky (influence/pitch) hours that auto-repeat
  returnedFreed: number; // Σ returned (scout/offer/visit) hours that free up on advance
  available: number; // pool − sticky = hours free to redeploy this week
  contestable: number; // contestable targets in play
  allocatedTotal: number; // Σ hours already committed across the board
  recommendTotal: number; // Σ hours of the recommended actions this week (≤ available)
  allocations: GmHourAllocation[]; // full board, best-first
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
    cap: number;
    contestable: number;
    stickyCommitted: number;
    returnedFreed: number;
    available: number;
    allocatedTotal: number;
    recommendTotal: number;
    allocations: GmHourAllocation[];
    prose: string;
  };

  nil: {
    rosterSpent: number;
    recruitSpent: number;
    phase: NilPhase;
    tilt: NilTilt;
    budget: { total: number; available: number; committed: number; breakdown: { facilityMaintenance: number; rosterNil: number; recruitNil: number } }; // L2 envelope
    recruitBudget: number; // recruit-NIL budget this cycle
    recruitSuggested: number; // Dynasty Points the suggested offers commit
    recruitFunded: number; // how many board targets got an offer
    hsNil: number; // L5 · recruit-NIL pool split to the HS channel
    portalNil: number; // L5 · recruit-NIL pool split to the portal channel
    rosterBudget: number; // roster-NIL budget (retention)
    offers: { position: string; name: string; amount: number; tag: NilTag }[]; // funded, highest first
    recruitStrategy: string;
    rosterStrategy: string;
    prose: string;
  };
}

// ── Engine ──────────────────────────────────────────────────────────────────

/** Where the program sits on the rebuild→contender arc, which sets its NIL tilt. */
export type NilPhase = "rebuild" | "ascending" | "contender";
export type NilTilt = "recruiting" | "split" | "roster";

const STRONG_STATUS = new Set<Status>(["Elite", "Good"]);
const WEAK_STATUS = new Set<Status>(["Critical", "Thin"]);

/** National standing that gates the top phase, so roster depth alone can't crown
 *  a G5 team a national "contender". */
export interface NationalContext {
  ovr: number; // team overall rating (TEAM_RATINGOVR)
  rank: number; // media-poll rank (0 = unranked)
}

/** Place the program on the rebuild→contender arc from BOTH roster depth and
 *  national standing. A rebuild has no stars worth protecting yet (spend NIL to
 *  LAND players); a contender has a deep roster AND real national standing, so
 *  its roster is the asset (spend to KEEP it); everyone else — including a deep
 *  but unranked/low-OVR G5 roster — is ascending and splits. */
export function classifyNilPhase(analysis: RosterAnalysis, ctx: NationalContext): { phase: NilPhase; tilt: NilTilt } {
  let strong = 0;
  let weak = 0;
  for (const g of analysis.groups) {
    if (STRONG_STATUS.has(g.status)) strong++;
    else if (WEAK_STATUS.has(g.status)) weak++;
  }
  const net = strong - weak;
  const nationallyStrong = (ctx.rank >= 1 && ctx.rank <= 25) || ctx.ovr >= NIL_CONTENDER_OVR;
  const phase: NilPhase = net <= -2 ? "rebuild" : net >= 2 && nationallyStrong ? "contender" : "ascending";
  const tilt: NilTilt = phase === "contender" ? "roster" : phase === "rebuild" ? "recruiting" : "split";
  return { phase, tilt };
}

/** The recruit-NIL budget: the recruitsNil blueprint line as points of the
 *  remaining pool. Shared by main.ts (to fund the board) and buildGmPlan (to
 *  show the total-vs-budget) so both agree on the number. */
export function recruitNilBudget(blueprint: { remaining: number; lines: { key: string; pct: number; points?: number }[] }): number {
  const line = blueprint.lines.find((l) => l.key === "recruitsNil");
  if (!line) return 0;
  return line.points ?? Math.round((line.pct / 100) * blueprint.remaining);
}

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

/** A contestable target can no longer be moved with hours once it's locked in
 *  (signed / hard commit). Everything else is in play. */
function isContestable(r: RecruitView): boolean {
  return !r.flip?.locked && r.stage !== "signed" && r.stage !== "hard";
}

/** Pitches (Soft/Hard Sell) are available only once the prospect is in his Top 5
 *  (Top 5 / Top 3 / Verbal). Before that only influence actions can be run. */
export function pitchesAvailable(stage: RecruitView["stage"]): boolean {
  return stage === "top5" || stage === "top3" || stage === "verbal";
}

// The recruiting.ts short action keys → the config action keys nextAction reasons
// about, so an action already on a prospect is recognized as active.
const ACTIVE_TO_CONFIG: Record<string, RecruitAction> = {
  social: "socialMedia", dm: "dm", ff: "friendsFamily", house: "sendTheHouse",
  soft: "softSell", hard: "hardSell", sway: "sway", visit: "visit", scholarship: "offer",
};
function activeConfigKeys(r: RecruitView): RecruitAction[] {
  return (r.actions ?? []).map((a) => ACTIVE_TO_CONFIG[a.key]).filter(Boolean) as RecruitAction[];
}

/** ScholarshipStatus values that mean an active scholarship offer is out (vs
 *  None / Revoked / Invalid). Guarded against the real enum in
 *  tests/parser/schema-guard.test.ts. */
export const SCHOLARSHIP_ACTIVE_STATUSES = ["New", "Offered", "Committed"] as const;

const SCHOLARSHIP_ACTIVE = new Set<string>(SCHOLARSHIP_ACTIVE_STATUSES);

/** True when the prospect has an active scholarship offer. */
export function hasScholarship(status: string): boolean {
  return SCHOLARSHIP_ACTIVE.has(status);
}

/** Hours a NEW action may add this week without busting the per-prospect cap
 *  (50, or 55 with a scholarship offered) — the cap minus what's already committed. */
function capRoomFor(r: RecruitView): number {
  const cap = hasScholarship(r.scholarship) ? PROSPECT_CAP.withScholarship : PROSPECT_CAP.base;
  return Math.max(0, cap - Math.max(0, r.allocatedHours ?? 0));
}

/** Map a board recruit onto nextAction's decision context. Offers belong to the
 *  money rail (not the hours plan) and the scout/dealbreaker signals aren't plumbed
 *  onto RecruitView yet, so those gates default off — the hours plan just picks the
 *  best influence/pitch escalation, tilted by momentum and bounded by the cap room. */
function toHoursCtx(r: RecruitView): RecruitHoursCtx {
  return {
    stage: r.stage,
    priority: r.priority,
    winPct: r.winPct,
    hasScholarship: hasScholarship(r.scholarship),
    canOffer: false, // offers are the money rail, not the hours plan
    scouted: true, // scouting signal not yet plumbed → assume scouted (no scout spam)
    dealbreakerOk: true, // dealbreaker not yet on RecruitView → don't gate here
    dealbreakerStrong: true,
    active: activeConfigKeys(r),
    momentum: r.momentum, // sliding races push harder, gaining ones ease
    capRoom: capRoomFor(r), // never recommend past the per-prospect cap
  };
}

// The cheapest influence actions, in order — the keep-warm floor (never Send the House).
const KEEP_WARM_LADDER: RecruitAction[] = ["socialMedia", "dm", "friendsFamily"];

/** The recommended NEXT action for a prospect, from nextAction's stage-gated ranked
 *  ladder (explicit tiers — no length-brittle positional math). Holds locked targets
 *  and heavily-invested leaders. Always a real action or nothing (never a fraction). */
function recommendAction(r: RecruitView): { label: string; hours: number; note: string } {
  if (!isContestable(r)) return { label: "", hours: 0, note: r.flip?.note || "locked" };
  // Comfortable leader who's already invested heavily → hold, don't overspend.
  if (r.rank === 1 && Math.max(0, r.allocatedHours ?? 0) >= 40) return { label: "", hours: 0, note: "leading — maintain" };
  const next = nextAction(toHoursCtx(r));
  if (!next.action) return { label: "", hours: 0, note: next.note };
  return { label: ACTION_LABELS[next.action], hours: next.hours, note: next.note };
}

/** The cheapest keep-warm action for a recruit — a small nudge so every target
 *  we're contesting edges forward this week (the "cover each recruit" spread). Only
 *  a truly locked target or a heavily-invested leader gets nothing; a comfortable
 *  lead still earns a cheap floor. Falls through to the full escalation when every
 *  cheap influence action is already running. */
function keepWarmAction(r: RecruitView): { label: string; hours: number; note: string } {
  if (!isContestable(r)) return { label: "", hours: 0, note: r.flip?.note || "locked" };
  if (r.rank === 1 && Math.max(0, r.allocatedHours ?? 0) >= 40) return { label: "", hours: 0, note: "leading — maintain" };
  const room = capRoomFor(r);
  const active = new Set(activeConfigKeys(r));
  const cheap = KEEP_WARM_LADDER.find((a) => !active.has(a) && ACTIONS[a].hours <= room);
  if (cheap) return { label: ACTION_LABELS[cheap], hours: ACTIONS[cheap].hours, note: "keep-warm" };
  return recommendAction(r); // fully warm on cheap actions (or capped) → the real next escalation
}

/**
 * Build the recruiting plan around the game's real mechanic: hours are spent on
 * DISCRETE actions. For each prospect it reports the hours already committed (read
 * from the save's action entries — visits, influence actions, pitches) and
 * recommends the next action to run, sized to how winnable and valuable the race
 * is. No fractional "+17" — every recommendation is a named action at its fixed cost.
 */
export function allocateHours(board: RecruitingBoard): GmHoursPlan {
  const cap = PROSPECT_CAP.base;
  const pool = Math.max(0, board.hoursTotal);
  const assigned = Math.max(0, board.hoursAssigned);

  // The game's own RecruitingHoursAssigned is the authoritative "hours left to assign"
  // basis: it equals, to the hour, the live sum of on-cap sticky actions (influence +
  // pitches, which auto-repeat weekly). available = pool − assigned, full stop.
  //
  // Do NOT subtract off-cap visits. They're future-dated (scheduled for a later week),
  // log 0h, and carry no stored cost — subtracting a count×constant estimate every
  // week pins available at 0 (sticky assigned auto-refills to near-pool). Scholarships
  // and visits are the "returned" bucket: one-time draws that free up next advance, not
  // ongoing commitments. offCapHours is kept only for the informational display.
  const offCapHours = board.recruits.flatMap((r) => r.actions ?? []).reduce((s, a) => s + (a.offCap ? a.hours : 0), 0);
  const stickyCommitted = assigned; // on-cap, auto-repeating (the game's own counter)
  const returnedFreed = offCapHours; // off-cap / scheduled visits — informational only
  const available = Math.max(0, pool - assigned);
  const recruits = [...board.recruits].sort((a, b) => b.priority - a.priority || b.winPct - a.winPct);
  const contestable = recruits.filter(isContestable);

  // Spread the free pool across the whole board: PASS 1 gives every contestable
  // recruit a cheap keep-warm action (priority order); PASS 2 upgrades the top
  // targets to their full recommended action with whatever budget is left. So each
  // recruit gets something and the recommended total never exceeds `available`.
  let remaining = available;
  const recFor = new Map<RecruitView, { label: string; hours: number; note: string }>();
  for (const r of recruits) {
    const warm = keepWarmAction(r);
    if (warm.hours > 0 && warm.hours <= remaining) {
      recFor.set(r, warm);
      remaining -= warm.hours;
    } else {
      recFor.set(r, warm.hours > 0 ? { label: "", hours: 0, note: "out of hours this week" } : warm);
    }
  }
  for (const r of recruits) {
    const full = recommendAction(r);
    const cur = recFor.get(r);
    if (cur && full.label && full.hours > cur.hours && full.hours - cur.hours <= remaining) {
      remaining -= full.hours - cur.hours;
      recFor.set(r, full);
    }
  }

  // Allocate in priority order (above), but DISPLAY in the in-game board order so the
  // GM tab's list matches the board on screen. recFor is keyed by recruit, so the
  // reordering just changes iteration order, not who got what.
  const displayOrder = [...board.recruits].sort((a, b) => (a.boardIndex ?? 0) - (b.boardIndex ?? 0));
  const allocations: GmHourAllocation[] = displayOrder.map((r) => {
    const nil = r.suggestedNil ?? { amount: 0, pct: 0, tag: "none" as NilTag };
    const spendable = nil.tag === "ask" || nil.tag === "push";
    const rec = recFor.get(r) ?? { label: "", hours: 0, note: "" };
    return {
      name: r.name,
      position: r.position,
      priority: r.priority,
      winPct: r.winPct,
      rank: r.rank ?? 0,
      rankSize: r.rankSize ?? 0,
      trend: (r.momentum ?? "flat") as Momentum,
      locked: !isContestable(r),
      stageLabel: r.stageLabel || "",
      pitchesLocked: isContestable(r) && !pitchesAvailable(r.stage),
      allocated: Math.max(0, r.allocatedHours ?? 0),
      // Off-cap actions (visits) log a BUNDLED HoursSpent (not the real proximity
      // cost the game charges), so show them as off-cap without a misleading figure.
      activeActions: (r.actions ?? []).map((a) => (a.offCap ? `${a.label} · off-cap` : `${a.label} ${a.hours}h`)),
      recommendLabel: rec.label,
      recommendHours: rec.hours,
      recommendNote: rec.note,
      nilAmount: spendable ? nil.amount : 0,
      nilTag: nil.tag,
      influence: r.influence?.you,
    };
  });

  const allocatedTotal = allocations.reduce((s, a) => s + a.allocated, 0);
  const recommendTotal = allocations.reduce((s, a) => s + a.recommendHours, 0);
  return { cap, pool, assigned, stickyCommitted, returnedFreed, available, contestable: contestable.length, allocatedTotal, recommendTotal, allocations };
}

const STATUS_RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };

/** The offseason portal class: always ≥ TRANSFER_FLOOR (you reload every cycle),
 *  sized to immediate need + attrition, topped up with the weakest groups as
 *  upgrades, capped at TRANSFER_CAP. Never returns an empty list. */
export function transferPlan(analysis: RosterAnalysis): GmClassSlot[] {
  const ranked = [...analysis.groups].sort(
    (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.graduating - a.graduating,
  );
  const nameOf = (g: (typeof ranked)[number]) => GROUP_NAMES[g.group as GroupKey] ?? g.group;
  const slots: GmClassSlot[] = [];
  const chosen = new Set<string>();
  const totalCount = () => slots.reduce((n, s) => n + s.count, 0);

  // 1. Immediate need (thin/critical now) and attrition (losing starters).
  for (const g of ranked) {
    if (IMMEDIATE_NEED.has(g.status)) {
      slots.push({ group: nameOf(g), status: g.status, count: g.status === "Critical" ? 2 : 1, reason: `${g.status.toLowerCase()} depth now` });
      chosen.add(g.group);
    } else if (g.graduating > 0) {
      slots.push({ group: nameOf(g), status: g.status, count: 1, reason: `${g.graduating} starter${g.graduating > 1 ? "s" : ""} leaving` });
      chosen.add(g.group);
    }
  }

  // 2. Top up to the floor with the weakest remaining groups as upgrades.
  for (const g of ranked) {
    if (totalCount() >= TRANSFER_FLOOR) break;
    if (chosen.has(g.group)) continue;
    slots.push({ group: nameOf(g), status: g.status, count: 1, reason: "best-available upgrade" });
    chosen.add(g.group);
  }

  // 3. Cap the class, trimming the least-important (last) slots first.
  while (totalCount() > TRANSFER_CAP && slots.length) {
    const last = slots[slots.length - 1];
    if (last.count > 1) last.count -= 1;
    else slots.pop();
  }
  return slots;
}

/** Split the recruiting class into an always-on portal class (transfers) and
 *  future-hole HS recruits, grounded in the roster health projection. */
function classPlan(analysis: RosterAnalysis): Pick<GmPlan["recruitingClass"], "transfers" | "hsRecruits" | "totalTransfers" | "totalHs"> {
  const transfers = transferPlan(analysis);
  const hsRecruits: GmClassSlot[] = [];
  for (const g of analysis.groups) {
    if (IMMEDIATE_NEED.has(g.windows.plusTwo)) {
      const name = GROUP_NAMES[g.group as GroupKey] ?? g.group;
      hsRecruits.push({
        group: name,
        status: g.windows.plusTwo,
        count: g.windows.plusTwo === "Critical" ? 2 : 1,
        reason: `${g.windows.plusTwo.toLowerCase()} in two years`,
      });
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
export function buildGmPlan(
  provider: RecordProvider,
  analysis: RosterAnalysis,
  board: RecruitingBoard,
  boardDemand: ChannelDemand = { hsTotal: 0, portalTotal: 0 },
): GmPlan {
  const teamRow = findUserTeamRow(provider.records(TEAM_UID));

  // L2 · Dynasty-Points budget envelope — consume the game's own numbers, never
  // recompute them (see recruiting-budget.ts / design §4).
  const envelope = budgetEnvelope(teamRow);
  const budget = envelope.total;
  const remaining = envelope.available;
  const maintenance = envelope.breakdown.facilityMaintenance;
  const rosterNilSpent = envelope.breakdown.rosterNil;
  const recruitNilSpent = envelope.breakdown.recruitNil;
  const grade = str(teamRow["ProgramPointsBudgetGrade"]) || "—";
  const prestige = num(teamRow["TeamPrestige"]);
  const level = num(teamRow["FacilitiesLevel"]) || 1;
  const tier = facilityTier(level);
  const nextTier = facilityTier(Math.min(5, level + 1));
  const pending = str(teamRow["PendingFacilityUpgrade"]);

  const stageKey = classifyStage(analysis.stage);
  const effects = rankEffects(analysis, remaining, rosterNilSpent, board.onBoard);

  // Dynasty Points → point amounts from the blueprint %s on the remaining budget.
  const lines = analysis.blueprint.lines.map((l) => ({
    key: l.key,
    label: l.label,
    pct: l.pct,
    points: l.points ?? Math.round((l.pct / 100) * remaining), // exact per-line points (sum to remaining)
    reason: l.reason,
  }));

  const cls = classPlan(analysis);
  const hoursPlan = allocateHours(board);
  const nilPhase = classifyNilPhase(analysis, {
    ovr: num(teamRow["TEAM_RATINGOVR"]),
    rank: num(teamRow["MediaPoll_CurrentRank"]),
  });

  // Concrete recruit-NIL spend from the enriched board (suggestBoardNil ran in
  // the composition layer, so board.recruits carry suggestedNil).
  const recruitBudget = recruitNilBudget(analysis.blueprint);
  // L5 · Channel split — fork the recruit-NIL pool into HS vs portal by board
  // demand (portal weighted, transfers NIL-dominated). Zero demand → 0/0.
  const channelNil = splitRecruitNil(recruitBudget, boardDemand);
  const funded = board.recruits.filter((r) => r.suggestedNil.amount > 0);
  const recruitSuggested = funded.reduce((s, r) => s + r.suggestedNil.amount, 0);
  const offers = [...funded]
    .sort((a, b) => b.suggestedNil.amount - a.suggestedNil.amount)
    .slice(0, 8)
    .map((r) => ({ position: r.position, name: r.name, amount: r.suggestedNil.amount, tag: r.suggestedNil.tag }));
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
      total: hoursPlan.pool,
      assigned: hoursPlan.assigned,
      cap: hoursPlan.cap,
      contestable: hoursPlan.contestable,
      stickyCommitted: hoursPlan.stickyCommitted,
      returnedFreed: hoursPlan.returnedFreed,
      available: hoursPlan.available,
      allocatedTotal: hoursPlan.allocatedTotal,
      recommendTotal: hoursPlan.recommendTotal,
      allocations: hoursPlan.allocations,
      prose: hoursProse(hoursPlan),
    },

    nil: {
      rosterSpent: rosterNilSpent,
      recruitSpent: recruitNilSpent,
      phase: nilPhase.phase,
      tilt: nilPhase.tilt,
      budget: { total: envelope.total, available: envelope.available, committed: envelope.committed, breakdown: envelope.breakdown },
      recruitBudget,
      recruitSuggested,
      recruitFunded: funded.length,
      hsNil: channelNil.hsNil,
      portalNil: channelNil.portalNil,
      rosterBudget: lines.find((l) => l.key === "rosterNil")?.points ?? 0,
      offers,
      recruitStrategy:
        "Offer inside the 0–200% band around each prospect's expected NIL. Above expected buys weekly influence, but permanently raises his floor — and that floor follows him onto your roster — so reserve overpays for must-win targets. Win below expected where your pipeline and school grades already carry the race.",
      rosterStrategy: `At the End-of-Season Recap, spend Roster NIL on your highest departure-risk starters — the game flags both portal and NFL-draft risk. Players now price up on production, so a breakout underclassman is your costliest keep. Hire a Contract Specialist in the preseason to lower expectations before the bill lands (you currently commit ${rosterNilSpent.toLocaleString()} points).`,
      prose: nilTiltProse(nilPhase, recruitNilSpent, rosterNilSpent),
    },
  };
}

function nextCeilingText(ceiling: string): string {
  return `the ${ceiling} range`;
}

/** Deterministic NIL prose: the phase-driven tilt is the headline call. */
function nilTiltProse(p: { phase: NilPhase; tilt: NilTilt }, recruitSpent: number, rosterSpent: number): string {
  const spend = `You've committed ${recruitSpent.toLocaleString()} to recruit NIL and ${rosterSpent.toLocaleString()} to roster NIL so far.`;
  switch (p.phase) {
    case "contender":
      return `You're built to win now — your roster is your most valuable asset, so tilt the budget toward Roster NIL and let your brand sell a smaller class. Losing a star to the portal is a multi-year setback. ${spend}`;
    case "rebuild":
      return `You're rebuilding — no stars worth protecting yet, so tilt toward Recruiting NIL. Spend it on two or three high-leverage targets, not scattershot offers, and lean on the gems your scouting turns up. ${spend}`;
    default:
      return `You're ascending — you now have players worth keeping, so split the budget between landing and retaining. Over-tilting to recruiting this year costs you the young talent you just landed. ${spend}`;
  }
}

/** Deterministic recruiting-hours prose: hours are spent on discrete actions, so
 *  this reports what's already committed and the next actions to run. */
function hoursProse(h: GmHoursPlan): string {
  if (h.allocations.length === 0) {
    return `Load your recruiting board and the GM will show what's committed to each prospect and the next action to run.`;
  }
  if (h.contestable === 0) {
    return `Every board target is signed or locked — no actions to run this week.`;
  }
  const committed = h.allocatedTotal > 0 ? `You've committed ${h.allocatedTotal} hours across the board. ` : "";
  const gated = h.allocations.filter((a) => a.pitchesLocked).length;
  const gateNote = gated > 0 ? ` Soft/Hard Sell stay locked until a recruit reaches his Top 5, so ${gated} target${gated > 1 ? "s" : ""} get influence actions (Send the House, Friends & Family) for now.` : "";
  return `${committed}Hours go on discrete actions — early on Social Media (5h), Friends & Family (25h), Send the House (50h); pitches (Soft Sell 20h, Hard Sell 40h) unlock at Top 5.${gateNote} Run the recommended action on each live target; this week's recommendations total ${h.recommendTotal} hours of your ${h.pool} pool.`;
}
