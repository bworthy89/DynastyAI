// Single source of truth for the IPC bridge's data contract.
//
// Both the preload bridge (electron/preload.ts) and the renderer's ambient
// window typing (src/renderer/window.d.ts) import these types, so the shape the
// main process returns and the shape the renderer consumes can never drift.
//
// This file is intentionally self-contained (no engine imports): it is the
// wire contract, decoupled from the internal engine types it is derived from.

/** Ordered stages of a full analysis, pushed over the "analyze:progress" channel
 *  (main → renderer) so the loading UI can show the real step it's on instead of
 *  a single static spinner. Steps flagged `llm` only take real time when an OpenAI
 *  key is set; without one they run deterministically and flash past. Shared by
 *  the main process (emitter) and the renderer (checklist) so the two can't drift. */
export const ANALYZE_STEPS = [
  { id: "reading", label: "Reading the save", llm: false },
  { id: "scoring", label: "Scoring the roster", llm: false },
  { id: "notes", label: "Writing scouting notes", llm: true },
  { id: "recruiting", label: "Reading the recruiting board", llm: true },
  { id: "plan", label: "Building the season plan", llm: true },
] as const;

/** The id of one analysis stage (see ANALYZE_STEPS). */
export type AnalyzeStepId = (typeof ANALYZE_STEPS)[number]["id"];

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

/** Whether an OpenAI API key is available for LLM prose, and where it came
 *  from. The key value itself is never sent to the renderer. */
export interface KeyStatus {
  hasKey: boolean;
  source: "saved" | "env" | "none";
}

/** LAN companion-server info, so the desktop can show where a phone connects. */
export interface LanInfo {
  running: boolean;
  code: string; // access code the phone enters
  ip: string; // the PC's LAN IPv4
  apiPort: number;
  uiPort: number;
  url: string; // full phone URL (code prefilled)
  qr: string; // QR of `url` as a PNG data URL ("" if generation failed)
}

/** One Dynasty-Points allocation line in the Blueprint recommendation. */
export interface BlueprintLineView {
  key: string; // "facilities" | "rosterNil" | "recruitsNil" | "staff"
  label: string;
  pct: number; // whole %, the 4 lines sum to 100
  points: number; // exact Dynasty Points; the 4 lines sum to `remaining`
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
  allocationCall: string; // concrete "allocate X to Y" recommendation
  allocationSource: "llm" | "deterministic"; // whether the LLM voiced it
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
  nil: {
    expectation: number; offer: number; offerPct: number;
    status: "none" | "under" | "at" | "over";
    floorRaised: boolean;
  };
  suggestedNil: { amount: number; pct: number; tag: "ask" | "push" | "hold" | "none" };
  stage: "top10" | "top5" | "top3" | "battle" | "verbal" | "hard" | "signed" | "unknown";
  stageLabel: string; // "" when unknown
  flip: { locked: boolean; note: string };
}

/** The Recruiting War Room: the user's board, ranked by program value. */
export interface RecruitingView {
  onBoard: number; // recruits on the user's board
  hoursTotal: number; // weekly recruiting-hours budget
  hoursAssigned: number; // hours assigned so far
  recruits: RecruitView[]; // the board, ranked
  usingLlm: boolean; // true if the LLM made the recommendation calls
}

/** One item in the Weekly Coach Briefing. */
export interface BriefingItemView {
  category: "urgent" | "opportunity" | "roster" | "recruiting" | "program";
  title: string;
  body: string;
}

/** The Weekly Coach Briefing: the week's most important items, curated from the
 *  roster/recruiting/blueprint engines and (with a key) voiced by the LLM. */
export interface BriefingView {
  header: string;
  week: number;
  stage: string;
  hasPrior: boolean; // false on the first-ever open of this dynasty (no diff yet)
  priorLabel: string; // e.g. "Year 1 · Wk 6" — the week we compared against ("" if none)
  items: BriefingItemView[];
  usingLlm: boolean; // true if the LLM curated + wrote the briefing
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
  reason: string;
}
export interface GmHourView {
  name: string;
  position: string;
  priority: number;
  winPct: number;
  rank: number; // the user's position among the prospect's schools (1 = leading; 0 = unknown)
  rankSize: number; // schools in the race (rivals + you)
  trend: "up" | "down" | "flat"; // week-over-week influence momentum
  locked: boolean; // signed / hard-commit — hours do nothing
  stageLabel: string; // funnel stage ("Top 10" / "Top 5" / …)
  pitchesLocked: boolean; // not yet Top 5 — Soft/Hard Sell unavailable
  allocated: number; // hours ALREADY committed to this prospect (from the save)
  activeActions: string[]; // discrete actions already on him (e.g. "Visit 50h")
  recommendLabel: string; // the recommended next action ("" = hold/maintain)
  recommendHours: number; // that action's fixed hour cost (0 when none)
  recommendNote: string; // why, when there's no action (locked / maintain / lost)
  nilAmount: number; // suggested NIL offer this cycle (0 when hold/none)
  nilTag: "ask" | "push" | "hold" | "none";
  cumulativeHours: number; // total hours invested across the cycle (persisted memory)
  influenceDelta: number; // influence change since last stored week (persisted memory)
}

/** The AI GM's full season operating plan. Every number is engine-computed from
 *  the save; the prose fields are the LLM's reasoning (or deterministic). */
export interface GmPlanView {
  stageKey: string;
  stageLabel: string;
  usingLlm: boolean; // true if the LLM wrote the reasoning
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
  hours: {
    total: number; assigned: number; cap: number; contestable: number;
    stickyCommitted: number; // sticky (influence / pitch) hours that auto-repeat each week
    returnedFreed: number; // returned (scout / offer / visit) hours freed on advance
    available: number; // total − sticky = hours free to redeploy this week
    allocatedTotal: number; recommendTotal: number;
    allocations: GmHourView[]; prose: string;
  };
  nil: {
    rosterSpent: number; recruitSpent: number;
    phase: "rebuild" | "ascending" | "contender";
    tilt: "recruiting" | "split" | "roster";
    budget: { total: number; available: number; committed: number; breakdown: { facilityMaintenance: number; rosterNil: number; recruitNil: number } };
    recruitBudget: number; recruitSuggested: number; recruitFunded: number;
    hsNil: number; portalNil: number;
    rosterBudget: number;
    offers: { position: string; name: string; amount: number; tag: "ask" | "push" | "hold" | "none" }[];
    recruitStrategy: string; rosterStrategy: string; prose: string;
  };
}

/** One game on the user team's schedule — a played result or an unplayed preview. */
export interface GameView {
  week: number;
  weekType: string;
  home: boolean;
  opponent: string;
  opponentIndex: number;
  played: boolean;
  result: "W" | "L" | "T" | null;
  teamScore: number;
  oppScore: number;
  network: string;
  date: string;
  isGameOfWeek: boolean;
  preview: {
    teamOvr: number; oppOvr: number;
    teamOff: number; oppDef: number;
    teamDef: number; oppOff: number;
    oppRank: number; oppPrestige: number; edge: number;
  };
}

/** The season schedule for the Dynasty Hub. */
export interface ScheduleView {
  team: string;
  teamOvr: number;
  record: { wins: number; losses: number; ties: number };
  rank: number;
  streak: number;
  games: GameView[];
  next: GameView[];
  last: GameView[];
}

/** One team in the national poll. */
export interface PollTeamView {
  rank: number;
  lastRank: number;
  movement: number; // + up, − down, 0 held/new
  name: string;
  teamIndex: number;
  ovr: number;
  isUser: boolean;
}

/** Around the Nation — the national picture (Phase 1: the media-poll Top 25). */
export interface NationView {
  poll: PollTeamView[];
  userEntry: PollTeamView | null; // pinned when the user is outside the Top 25
  userRanked: boolean;
}

/** One unit (Offense / Defense / Special Teams) rolled up from its groups. */
export interface UnitView {
  key: "offense" | "defense" | "specialTeams";
  name: string;
  status: GroupStatus;
  score: number;
  neediest: { group: string; status: GroupStatus } | null;
}

/** Team Summary — the three units plus a recruiting Class Pulse, attention-colored. */
export interface TeamSummaryView {
  units: UnitView[];
  classPulse: { status: GroupStatus; needsCovered: number; needsTotal: number; boardSize: number };
}

/** The Coach Point advisor — the user's head coach + talent-tree state + the
 *  next-spend recommendation (Coach Points are a currency separate from Dynasty
 *  Points, upgrading only this coach's own tree). */
export interface CoachView {
  present: boolean;
  isUser: boolean;
  name: string;
  archetype: string;
  specialty: string;
  level: number;
  prestige: string;
  points: number;
  newToProgram: boolean;
  program: string;
  unlockedTrees: number;
  lockedTrees: number;
  totalPurchasable: number;
  totalSpent: number;
  activeTreeName: string; // the coach's archetype tree (from DominantArchetype)
  activeTierCost: number; // real CP cost of a tier in the active tree (entry tier)
  activeTreeFlat: boolean; // single-tier perk tree (cost is "each", not "per tier")
  focusBranches: string[]; // active-tree branches for the roster's weakest groups
  unlockName: string; // best phase-fit tree to build toward unlocking ("" if none)
  unlockReq: string; // that tree's unlock requirement
  prose: string; // the recommendation (LLM-voiced or deterministic)
  usingLlm: boolean;
}

/** One projected year for a position group in the 4-Year Need-Grid. */
export interface NeedGridYearView {
  year: number; // 1..4
  projectedDepth: number; // bodies that year (current roster only, no incoming recruits)
  starterOvr: number;
  status: GroupStatus;
  surplusDeficit: number; // projectedDepth − target (negative = short)
  confidence: string; // "firm" | "soft" | "speculative" — decays with distance
  assumptions: string[]; // what the deficit is conditional on
}

/** One position group's 4-year outlook: its year-by-year projection, the first
 *  year it falls short, and the recruiting channel that hole routes to
 *  (portal for a near-term hole, HS for a later one with development runway). */
export interface NeedGridGroupView {
  group: string; // e.g. "DL"
  name: string; // e.g. "Defensive Line"
  years: NeedGridYearView[]; // length 4
  firstNeedYear: number | null; // first year below Adequate
  channelHint: string | null; // "portal" | "hs" | null
}

/** One position group's target on the recruiting board: how many, via which
 *  channel, and the year the need opens. */
export interface BoardSlotView {
  group: string; // e.g. "OL"
  name: string; // e.g. "Offensive Line"
  channel: string; // "portal" | "hs"
  count: number;
  needYear: number; // the year the group first falls short
  reason: string;
}

/** The recruiting Class Plan (Board Composition): how many to sign this cycle and
 *  the per-position HS/portal split, capped at the 35-board limit. */
export interface BoardPlanView {
  returners: number; // roster still here next year
  openSpots: number; // 85 − returners = spots to fill this cycle
  classSize: number; // top-line target signees
  boardTotal: number; // total board targets (≤ 35)
  hsTotal: number;
  portalTotal: number;
  slots: BoardSlotView[]; // priority order (earliest need first)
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
  schedule: ScheduleView; // the season schedule (Dynasty Hub)
  nation: NationView; // Around the Nation — national poll (+ leaders/classes in-season)
  summary: TeamSummaryView; // unit rollups + class pulse
  coach: CoachView; // Coach Point advisor
  needGrid: NeedGridGroupView[]; // 4-year roster projection → recruiting channel per group
  boardPlan: BoardPlanView; // recruiting class composition: how many, HS vs portal
  costCalibration: CostCalibrationView[]; // observed-vs-assumed action costs from the week-over-week journal
}

/** One action's assumed-vs-observed hour cost, from the cost journal's reconciliation. */
export interface CostCalibrationView {
  action: string; // config action key (scout / offer / visit / …)
  assumed: number; // the config's cost
  observed: number; // the most common HoursSpent the game actually charged
  samples: number; // observations behind `observed`
  agrees: boolean; // observed === assumed
}
