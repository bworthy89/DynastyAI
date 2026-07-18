// Single source of truth for the IPC bridge's data contract.
//
// Both the preload bridge (electron/preload.ts) and the renderer's ambient
// window typing (src/renderer/window.d.ts) import these types, so the shape the
// main process returns and the shape the renderer consumes can never drift.
//
// This file is intentionally self-contained (no engine imports): it is the
// wire contract, decoupled from the internal engine types it is derived from.

/** Health band for a position group, always rendered alongside a text label. */
export type GroupStatus = "Elite" | "Good" | "Adequate" | "Thin" | "Critical";

/** One roster player, flattened to the fields the UI renders. */
export interface PlayerView {
  firstName: string;
  lastName: string;
  position: string;
  overall: number;
  schoolYear: string;
  redshirt: string;
  dev: string;
}

/** One position group as presented to the renderer: engine health numbers plus
 *  the merged scouting briefing (prose + its source). */
export interface GroupView {
  group: string; // e.g. "RB"
  name: string; // e.g. "Running Back"
  count: number;
  topOverall: number;
  score: number;
  status: GroupStatus;
  windows: { now: string; next: string; plusTwo: string };
  graduating: number;
  bestReturner: number;
  prose: string; // the briefing text
  proseSource: "llm" | "deterministic";
  players: PlayerView[];
  subscores: { starterQuality: number; depth: number; backupQuality: number; future: number };
}

/** Whether an Anthropic API key is available for LLM prose, and where it came
 *  from. The key value itself is never sent to the renderer. */
export interface KeyStatus {
  hasKey: boolean;
  source: "saved" | "env" | "none";
}

/** One Dynasty-Points allocation line in the Blueprint recommendation. */
export interface BlueprintLineView {
  key: string; // "facilities" | "rosterNil" | "recruitsNil" | "staff"
  label: string;
  pct: number; // whole %, the 4 lines sum to 100
  score: number; // raw 0..100 value score
  reason: string;
}

/** The Dynasty Blueprint recommendation: how to allocate program budget. */
export interface BlueprintView {
  budget: number;
  remaining: number;
  spent: number;
  lines: BlueprintLineView[]; // sorted by pct desc
  topLineKey: string; // the biggest marginal gain
  note: string;
}

/** One ranked prospect in the Recruiting War Room. */
export interface RecruitView {
  name: string;
  position: string;
  stars: number;
  overall: number;
  homeState: string;
  pipeline: string;
  nationalRank: number;
  positionRank: number;
  priority: number; // 0..100
  winPct: number; // 0..100
  needStatus: GroupStatus; // the binding constraint for this position group
  recommendation: string; // Secure now / Go all-in / Swing / Reduce / Drop target
  reason: string;
  factors: { talent: number; need: number; commit: number; dev: number }; // 0..100
  influence: { you: number; topRival: number; topRivalName: string };
  hoursSpent: number; // hours assigned to this target (in-season)
  scholarship: string; // ScholarshipStatus
  favorite: boolean;
}

/** The Recruiting War Room: the user's board, ranked by program value. */
export interface RecruitingView {
  onBoard: number; // recruits on the user's board
  hoursTotal: number; // weekly recruiting-hours budget
  hoursAssigned: number; // hours assigned so far
  recruits: RecruitView[]; // the board, ranked
  usingLlm: boolean; // true if Claude made the recommendation calls
}

/** One item in the Weekly Coach Briefing. */
export interface BriefingItemView {
  category: "urgent" | "opportunity" | "roster" | "recruiting" | "program";
  title: string;
  body: string;
}

/** The Weekly Coach Briefing: the week's most important items, curated from the
 *  roster/recruiting/blueprint engines and (with a key) voiced by Claude. */
export interface BriefingView {
  header: string;
  week: number;
  stage: string;
  hasPrior: boolean; // false on the first-ever open of this dynasty (no diff yet)
  priorLabel: string; // e.g. "Year 1 · Wk 6" — the week we compared against ("" if none)
  items: BriefingItemView[];
  usingLlm: boolean; // true if Claude curated + wrote the briefing
}

// ── AI GM season plan ───────────────────────────────────────────────────────

export interface GmCoachView {
  role: "OC" | "DC" | "ST";
  name: string;
  specialty: string;
  archetype: string;
  prestige: number;
  yearsLeft: number;
}
export interface GmEffectView {
  key: string;
  label: string;
  kind: "staff" | "equipment";
  why: string;
}
export interface GmClassSlotView {
  group: string;
  status: GroupStatus;
  count: number;
}
export interface GmHourView {
  name: string;
  position: string;
  priority: number;
  winPct: number;
  hours: number;
}

/** The AI GM's full season operating plan. Every number is engine-computed from
 *  the save; the prose fields are Claude's reasoning (or deterministic). */
export interface GmPlanView {
  stageKey: string;
  stageLabel: string;
  usingLlm: boolean; // true if Claude wrote the reasoning
  verdict: { budget: number; remaining: number; grade: string; tierName: string; ceiling: string; prestige: number; thesis: string };
  points: { remaining: number; lines: { key: string; label: string; pct: number; points: number; reason: string }[]; prose: string };
  facilities: {
    level: number; tierName: string; ceiling: string; slots: number; maintenanceReserve: number;
    pendingUpgrade: string; canUpgrade: boolean; nextTier: string; nextCeiling: string;
    effectPriorities: GmEffectView[]; prose: string;
  };
  staff: {
    coordinators: GmCoachView[]; supportSlots: number; supportFilled: number;
    supportPriorities: GmEffectView[]; coachName: string; coachArchetype: string; prose: string;
  };
  recruitingClass: { transfers: GmClassSlotView[]; hsRecruits: GmClassSlotView[]; totalTransfers: number; totalHs: number; prose: string };
  hours: { total: number; assigned: number; allocations: GmHourView[]; prose: string };
  nil: { rosterSpent: number; recruitSpent: number; recruitStrategy: string; rosterStrategy: string; prose: string };
}

/** The full result of analyzing one save. */
export interface AnalyzeResult {
  team: string;
  season: number;
  stage: string;
  week: number;
  rosterSize: number;
  usingLlm: boolean; // true if any group's prose came from the LLM
  briefing: BriefingView; // the week's coach briefing (the landing view)
  groups: GroupView[]; // in the engine's group order
  blueprint: BlueprintView; // Dynasty Points allocation advice
  recruiting: RecruitingView; // ranked recruiting board
  gmPlan: GmPlanView; // the AI GM's integrated season plan
}
