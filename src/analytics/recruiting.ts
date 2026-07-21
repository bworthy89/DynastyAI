import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeam, findUserTeamRow } from "../domain/normalize-team.js";
import { POSITION_TO_GROUP, type GroupKey, type Status } from "./config.js";
import { ACTIONS, ACTION_TYPE_ALIASES, ACTION_LABELS, type RecruitAction as ActionKey } from "./recruiting-actions-config.js";
import type { ActionObservation } from "./recruiting-actions.js";
import {
  FACTOR_WEIGHTS,
  FACTOR_FLOOR,
  DEV_VALUE,
  NEED_BY_STATUS,
  REC_THRESHOLDS,
  NIL_PUSH_MAX,
  NIL_PUSH_MIN,
  NIL_WINNING,
  NIL_PRI_LO,
  NIL_PRI_HI,
} from "./recruiting-config.js";

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317; // UserRecruitTarget — the user's board targets
const ARRAY_SLOTS = Array.from({ length: 10 }, (_, i) => `ProspectTargetSchool${i}`);
const STATUS_RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };

/** A board target's NIL posture: where the current offer sits against the
 *  prospect's expected amount, and whether it has permanently raised his floor. */
export interface TargetNil {
  expectation: number; // the prospect's current expected NIL (0 until the window opens)
  offer: number; // your current offer (0 = none made yet)
  offerPct: number; // offer as % of expectation (0 if either is 0)
  status: "none" | "under" | "at" | "over";
  floorRaised: boolean; // offer sits above the ORIGINAL ask → permanent floor bump
}

/**
 * Read a target's NIL offer against expectation. The offer band is 0–200% of
 * expected: above expected buys weekly influence but permanently raises the
 * player's floor (it follows him onto the roster), at expected is neutral,
 * below expected is a weekly drag you take on purpose when your grades carry
 * the race. `floorRaised` compares against the ORIGINAL ask so an already-
 * inflated expectation still reads as a raised floor.
 */
export function assessTargetNil(expectation: number, original: number, offer: number): TargetNil {
  const exp = Math.max(0, expectation);
  const orig = original > 0 ? original : exp;
  const off = Math.max(0, offer);
  const offerPct = exp > 0 && off > 0 ? Math.round((off / exp) * 100) : 0;
  let status: TargetNil["status"];
  if (off === 0) status = "none";
  else if (exp === 0) status = "over";
  else if (off >= exp * 1.02) status = "over";
  else if (off <= exp * 0.98) status = "under";
  else status = "at";
  const floorRaised = orig > 0 && off > orig;
  return { expectation: exp, offer: off, offerPct, status, floorRaised };
}

/** The CFB27 commitment funnel. The save's RecruitStage baseline is "Top10"
 *  (verified) and narrows Top10 → Top5 → Top3 → Battle → SoftCommitted (verbal) →
 *  HardCommitted → Signed. "Battle" is the contested pre-commit stage. */
export type FunnelStage = "top10" | "top5" | "top3" | "battle" | "verbal" | "hard" | "signed" | "unknown";

/**
 * Normalize the save's RecruitStage into the funnel. "Top10" and "Invalid" are
 * verified against a real save; the narrowed stages can't appear until in-season
 * so their spelling stays permissive (substring match on the TopN / commit
 * pattern) and anything unrecognized DEGRADES to "unknown" — which renders
 * nothing, so a wrong guess never reaches the user.
 */
export function parseRecruitStage(v: unknown): FunnelStage {
  if (typeof v !== "string") return "unknown";
  const s = v.toUpperCase();
  if (!s || s.includes("INVALID")) return "unknown";
  if (s.includes("SIGN")) return "signed";
  if (s.includes("HARD")) return "hard";
  if (s.includes("VERBAL") || s.includes("SOFT")) return "verbal";
  if (s.includes("BATTLE")) return "battle"; // real contested pre-commit stage
  if (s.includes("TOP")) {
    if (s.includes("3")) return "top3";
    if (s.includes("5")) return "top5";
    if (s.includes("10") || s.includes("8")) return "top10"; // 10 = baseline; 8 = legacy widest
  }
  if (s.includes("OPEN") || s.includes("INTEREST")) return "top10"; // the guide's "Open" = the Top 10 baseline
  return "unknown";
}

const FUNNEL_LABEL: Record<FunnelStage, string> = {
  top10: "Top 10",
  top5: "Top 5",
  top3: "Top 3",
  battle: "Battle",
  verbal: "Verbal",
  hard: "Hard Commit",
  signed: "Signed",
  unknown: "",
};
export function funnelStageLabel(stage: FunnelStage): string {
  return FUNNEL_LABEL[stage];
}

/** Development-trait → 0..1 recruiting factor. Unknown/hidden traits fall back to
 *  the Normal value. DEV_VALUE keys are guarded against the real TraitDevelopment
 *  enum in tests/parser/schema-guard.test.ts. */
export function devFactor(dev: string): number {
  return DEV_VALUE[dev] ?? DEV_VALUE.Normal;
}

export interface FlipGuidance {
  locked: boolean; // no longer contestable (hard commit / signed)
  note: string; // one-line late-cycle guidance ("" when nothing to say)
}

/**
 * Given the funnel stage and whether the user leads in influence, what can you
 * actually do? Hard/Signed are locked (dealbreaker aside). A Verbal is the
 * volatile window: protect yours to Early Signing Day, or out-earn a rival's
 * before ESD to flip it. Lead inference is `you >= topRival`.
 */
export function flipGuidance(stage: FunnelStage, youLead: boolean): FlipGuidance {
  switch (stage) {
    case "signed":
      return { locked: true, note: "signed" };
    case "hard":
      return { locked: true, note: "locked — dealbreaker only" };
    case "verbal":
      return youLead
        ? { locked: false, note: "verbal to you — hold your lead to Early Signing Day" }
        : { locked: false, note: "verbal elsewhere — out-earn the leader before Early Signing Day to flip" };
    case "top3":
      return { locked: false, note: youLead ? "leading the Top 3" : "in the Top 3 — keep earning" };
    case "battle":
      return { locked: false, note: youLead ? "leading a recruiting battle" : "in a recruiting battle — keep earning" };
    case "top5":
      return { locked: false, note: "in the Top 5" };
    default:
      // top10 baseline / unknown: nothing actionable yet, so no per-row noise.
      return { locked: false, note: "" };
  }
}

export type Momentum = "up" | "down" | "flat";

/** A recruiting action the user has committed to a prospect (hours are spent on
 *  discrete actions, not a granular slider). Read from the save. */
export interface RecruitAction {
  key: string;
  label: string;
  hours: number;
  offCap?: boolean; // off the per-prospect cap (visits) — draws on the team pool, not the 50/prospect cap
}

// The boolean influence-action fields on a target → their labels + hour costs.
// Madden lineage: the save's RecruitingActionType enum influence band is
// SearchSocialMedia(5) / ContactHighSchoolCoaches(6) / ContactFriendsAndFamily(7) /
// SendTheHouse(9). CFB27's UI shows Social Media(5h) / DM the Player(10h) / Friends &
// Family(25h) / Send the House(50h). Three map by name; by elimination + cost order
// the "ContactHighSchoolCoaches" slot IS "DM the Player" (10h) — the old HS-coaches
// slot repurposed. There is no separate "Contact HS Coaches" action in CFB27.
const INFLUENCE_ACTIONS: { field: string; key: string; label: string; hours: number }[] = [
  { field: "SearchSocialMedia", key: "social", label: "Social Media", hours: 5 },
  { field: "ContactHighSchoolCoaches", key: "dm", label: "DM the Player", hours: 10 },
  { field: "ContactFriendsAndFamily", key: "ff", label: "Friends & Family", hours: 25 },
  { field: "SendTheHouse", key: "house", label: "Send the House", hours: 50 },
];

// The short key the GM planner recommends against (gm-plan INFLUENCE_ACTIONS /
// PITCH_ACTIONS). Actions read from the feedback log resolve to these so an action
// already run is recognized as active and not re-recommended by keep-warm.
const RECO_KEY: Partial<Record<ActionKey, string>> = {
  socialMedia: "social",
  dm: "dm",
  friendsFamily: "ff",
  sendTheHouse: "house",
  softSell: "soft",
  hardSell: "hard",
  visit: "visit",
};

const truthy = (v: unknown): boolean => v === true || String(v ?? "").toLowerCase() === "true";
const isBinRef = (v: unknown): boolean => /^[01]{32}$/.test(String(v ?? "")) && String(v) !== "0".repeat(32);

/** Collect the RecruitingActionFeedbackEntry rows a target's feedback arrays point
 *  to (deduped across the two feedback refs). */
function feedbackEntries(provider: RecordProvider, target: Row): Row[] {
  const out: Row[] = [];
  const seen = new Set<string>();
  for (const fref of ["RecruitingFeedback", "ImmediateRecruitingFeedback"]) {
    const arr = provider.refRecord(target[fref]);
    if (!arr) continue;
    for (const k of Object.keys(arr)) {
      if (!/^RecruitingActionFeedbackEntry\d+$/.test(k)) continue;
      const ref = arr[k];
      if (!isBinRef(ref) || seen.has(String(ref))) continue;
      seen.add(String(ref));
      const e = provider.refRecord(ref);
      if (e) out.push(e);
    }
  }
  return out;
}

/** Read the actions a user has ALREADY committed to a prospect this cycle: visits
 *  (from the action-feedback entries, which carry the real HoursSpent), plus the
 *  queued influence actions and any active pitch. Sum = hours allocated. */
export function readRecruitActions(provider: RecordProvider, target: Row): { allocatedHours: number; actions: RecruitAction[] } {
  const actions: RecruitAction[] = [];

  // Visits / run actions with a real hour cost, from the feedback entries. A
  // scholarship offer (RecruitingActionType OFFERSCHOLARSHIP) is logged with 0
  // HoursSpent, but the game bills a flat 5h the week you offer — count it
  // explicitly, at most once per prospect. It lives only in this cycle's feedback,
  // so it naturally drops off next week (one-time cost, no carryover).
  let scholarshipCharged = false;
  for (const e of feedbackEntries(provider, target)) {
    const type = str(e["RecruitingActionType"]);
    if (/scholar/i.test(type)) {
      if (scholarshipCharged) continue;
      scholarshipCharged = true;
      actions.push({ key: "scholarship", label: "Scholarship", hours: 5 });
      continue;
    }
    const logged = num(e["HoursSpent"]);
    if (logged <= 0) continue; // scouting and other 0-hour feedback — not an allocation
    const isVisit = /visit/i.test(type);
    // The save's RecruitingActionType is a Madden-lineage internal name
    // (GenericHoursAction_First, ContactHighSchoolCoaches, …). Resolve it to a clean
    // label via the config alias map; fall back to a spaced-out enum name if unknown.
    const aliasKey = ACTION_TYPE_ALIASES[type.toLowerCase()];
    const label = aliasKey ? ACTION_LABELS[aliasKey] : type.replace(/([a-z])([A-Z])/g, "$1 $2");
    // Key to the recommender's space so keep-warm dedups it; fall back to a
    // namespaced key for feedback types with no recommendation equivalent.
    const key = aliasKey ? RECO_KEY[aliasKey] ?? `fb:${type}` : `fb:${type}`;
    // A visit's cost is PROXIMITY-based (the logged HoursSpent is the real cost —
    // e.g. 15h for a close recruit, more when far). Visits are OFF the per-prospect
    // cap (they draw on the team pool and return weekly), so show the real cost but
    // keep it out of the prospect's allocated total.
    actions.push({ key, label, hours: logged, offCap: isVisit || undefined });
  }

  // Queued weekly influence actions (boolean fields).
  for (const a of INFLUENCE_ACTIONS) {
    if (truthy(target[a.field])) actions.push({ key: a.key, label: a.label, hours: a.hours });
  }

  // Active pitches live in the ActivePitches[] array (ActiveRecruitingPitch rows,
  // each carrying an Intensity: SoftSell/HardSell/Sway). The legacy SwayPitch enum
  // reads "Invalid" even when pitches are active, so read the array — otherwise the
  // 20–40h pitch hours are invisible and the assigned-hours picture is way off.
  const pitchArr = provider.refRecord(target["ActivePitches"]);
  if (pitchArr) {
    for (const k of Object.keys(pitchArr)) {
      if (k.startsWith("_")) continue;
      const p = provider.refRecord(pitchArr[k]);
      if (!p) continue;
      const intensity = str(p["Intensity"]);
      if (!intensity || /invalid/i.test(intensity)) continue;
      const pitch: ActionKey = /hard/i.test(intensity) ? "hardSell" : /sway/i.test(intensity) ? "sway" : "softSell";
      actions.push({ key: RECO_KEY[pitch] ?? "pitch", label: ACTION_LABELS[pitch], hours: ACTIONS[pitch].hours });
    }
  }

  // A scheduled (upcoming) visit reserves off-cap hours from the team pool now
  // (proximity-priced — use the config estimate). Off-cap + "returned": it draws this
  // week but frees up next week, so it's not attached to the prospect afterward.
  if (isBinRef(target["ScheduledVisit"])) {
    actions.push({ key: "visit", label: "Visit", hours: ACTIONS.visit.hours, offCap: true });
  }

  // An action can surface both as a feedback-log entry AND its queued boolean field
  // (e.g. DM logged this week with its boolean still set) — keep one per key so it's
  // neither double-listed nor double-counted. Feedback entries come first, so a visit
  // keeps its real logged hours.
  const seen = new Set<string>();
  const unique = actions.filter((a) => (seen.has(a.key) ? false : (seen.add(a.key), true)));
  // Per-prospect allocated hours exclude off-cap actions (visits) — those draw on
  // the team pool, not the 50/prospect cap.
  return { allocatedHours: unique.reduce((s, a) => s + (a.offCap ? 0 : a.hours), 0), actions: unique };
}

/** Every action the game logged on the user's board this cycle, as raw
 *  {type, HoursSpent} observations — the input to the cost-journal reconciler.
 *  Absent table → []. */
export function collectActionObservations(provider: RecordProvider): ActionObservation[] {
  let targets: Row[] = [];
  try { targets = provider.records(USER_TARGET_UID); } catch { return []; }
  const obs: ActionObservation[] = [];
  for (const t of targets) {
    for (const e of feedbackEntries(provider, t)) {
      const type = str(e["RecruitingActionType"]);
      // Visits log a BUNDLED HoursSpent (weekly engagement, not the visit's own
      // cost — the reason visits are off-cap/proximity-priced), so they'd pollute
      // the cost reconciliation with a permanent false mismatch. Skip them.
      if (/visit/i.test(type)) continue;
      obs.push({ type, hours: num(e["HoursSpent"]) });
    }
  }
  return obs;
}

/** The user's standing among a prospect's interested schools: how many schools
 *  sit ahead of the user (rank 1 = leading) out of `size` total (rivals + you). */
export function schoolRank(you: number, rivalInfluences: number[]): { rank: number; size: number } {
  const ahead = rivalInfluences.filter((inf) => inf > you).length;
  return { rank: ahead + 1, size: rivalInfluences.length + 1 };
}

/** Week-over-week influence trend on a target — the momentum the hours plan tilts
 *  toward (gaining) or away from (sliding). */
export function momentumOf(you: number, lastWeek: number): Momentum {
  if (you > lastWeek) return "up";
  if (you < lastWeek) return "down";
  return "flat";
}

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
  needStatus: Status; // the binding constraint for this position group
  recommendation: string;
  reason: string;
  factors: { talent: number; need: number; commit: number; dev: number }; // 0..100 for display
  influence: { you: number; topRival: number; topRivalName: string };
  rank: number; // the user's position among the prospect's schools (1 = leading; 0 = unknown)
  rankSize: number; // schools in the race (rivals + you); 0 = unknown
  momentum: Momentum; // week-over-week influence trend (gaining / sliding / flat)
  allocatedHours: number; // hours ALREADY committed to this prospect (sum of active actions)
  actions: RecruitAction[]; // the discrete actions currently on this prospect
  hoursSpent: number; // ProspectHoursSpentCurrent (in-week processed; ~0 pre-advance)
  scholarship: string; // ScholarshipStatus (None / Offered / Committed…)
  favorite: boolean;
  nil: TargetNil; // per-target NIL posture (inert until the offer window opens)
  suggestedNil: NilSuggestion; // the engine's recommended offer this cycle
  stage: FunnelStage; // normalized commitment funnel stage
  stageLabel: string; // display label ("" when unknown)
  flip: FlipGuidance; // late-cycle lock/protect/contest guidance
  boardIndex?: number; // position on the in-game board (RecruitingBoard.Recruits[] order)
}

/** The engine's suggested NIL offer for a board target. */
export type NilTag = "ask" | "push" | "hold" | "none";
export interface NilSuggestion {
  amount: number; // suggested offer in Dynasty Points (0 when hold/none)
  pct: number; // offer as % of expectation (0 when hold/none)
  tag: NilTag; // ask = at expectation, push = above, hold = budget can't cover, none = no expectation
}
export interface BoardNilPlan {
  suggestions: NilSuggestion[]; // aligned to the input recruits order
  total: number; // Dynasty Points the suggestions commit
  funded: number; // how many recruits got an offer
  budget: number; // the recruit-NIL budget it worked within
}

/** The base offer a recruit warrants before budget: their expectation, pushed
 *  above only when high priority AND not yet winning. */
function desiredOffer(r: RecruitView): NilSuggestion {
  const exp = r.nil.expectation;
  if (exp <= 0) return { amount: 0, pct: 0, tag: "none" };
  let pct = 100;
  if (r.winPct < NIL_WINNING) {
    const priBoost = clamp01((r.priority - NIL_PRI_LO) / (NIL_PRI_HI - NIL_PRI_LO));
    const contest = clamp01((NIL_WINNING - r.winPct) / NIL_WINNING);
    const push = NIL_PUSH_MAX * priBoost * contest;
    if (push >= NIL_PUSH_MIN) pct = Math.round(100 + push * 100); // else not worth a floor raise
  }
  // Respect the floor: never recommend below what you've already committed. A drop
  // below a promised offer is a live influence penalty and follows him onto the
  // roster, so the suggestion holds at max(desired, current offer).
  const desired = Math.round((exp * pct) / 100);
  const amount = Math.max(desired, Math.max(0, r.nil.offer));
  return { amount, pct: Math.round((amount / exp) * 100), tag: amount > exp ? "push" : "ask" };
}

/**
 * Suggest a NIL offer for each board target: fund each at (or, for a
 * high-priority contested target, above) their expectation, spending in
 * priority order until the recruit-NIL budget is gone. Targets the budget
 * can't reach are "hold"; targets with no known expectation are "none".
 * Returns suggestions aligned to the input order plus the committed total.
 */
export function suggestBoardNil(recruits: RecruitView[], budget: number): BoardNilPlan {
  const cap = Math.max(0, budget);
  const desired = recruits.map(desiredOffer);
  const order = recruits.map((_, i) => i).sort((a, b) => recruits[b].priority - recruits[a].priority);
  const suggestions: NilSuggestion[] = recruits.map(() => ({ amount: 0, pct: 0, tag: "hold" }));

  let remaining = cap;
  let total = 0;
  let funded = 0;
  for (const i of order) {
    const d = desired[i];
    if (d.tag === "none") {
      suggestions[i] = d;
      continue;
    }
    if (d.amount <= remaining) {
      suggestions[i] = d;
      remaining -= d.amount;
      total += d.amount;
      funded += 1;
    } // else leave as the default "hold"
  }
  return { suggestions, total, funded, budget: cap };
}

export interface RecruitingBoard {
  onBoard: number; // recruits on the user's board
  hoursTotal: number; // weekly recruiting-hours budget
  hoursAssigned: number; // hours assigned so far (0 in preseason)
  recruits: RecruitView[]; // the board, ranked by priority
}

interface GroupSignal {
  group: GroupKey;
  status: Status;
  windows: { plusTwo: Status };
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

/** Worse of now / +2 status per group — the binding recruiting constraint. */
function needByGroup(groups: GroupSignal[]): Record<string, { need: number; status: Status }> {
  const out: Record<string, { need: number; status: Status }> = {};
  for (const g of groups) {
    const worst = STATUS_RANK[g.status] <= STATUS_RANK[g.windows.plusTwo] ? g.status : g.windows.plusTwo;
    out[g.group] = { need: NEED_BY_STATUS[worst] ?? 0.5, status: worst };
  }
  return out;
}

const STAR_ENUM: Record<string, number> = {
  ZERO_STAR: 0,
  ONE_STAR: 1,
  TWO_STAR: 2,
  THREE_STAR: 3,
  FOUR_STAR: 4,
  FIVE_STAR: 5,
};

function parseStars(v: unknown): number {
  if (typeof v === "number") return Math.max(0, Math.min(5, Math.round(v)));
  const s = str(v).toUpperCase();
  if (s in STAR_ENUM) return STAR_ENUM[s];
  const digit = s.match(/[0-5]/);
  if (digit) return Number(digit[0]);
  const words: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  for (const [w, n] of Object.entries(words)) if (s.includes(w)) return n;
  return 0;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

function talentFactor(stars: number, overall: number): number {
  const star = stars / 5;
  const ovr = clamp01((overall - 55) / 30);
  return clamp01(0.6 * star + 0.4 * ovr);
}

function weightedGeomean(parts: { v: number; w: number }[]): number {
  const totalW = parts.reduce((s, p) => s + p.w, 0) || 1;
  let logsum = 0;
  for (const p of parts) logsum += p.w * Math.log(Math.max(FACTOR_FLOOR, clamp01(p.v)));
  return Math.exp(logsum / totalW);
}

function labelFor(priority: number, winPct: number): string {
  if (priority >= REC_THRESHOLDS.highPriority) {
    if (winPct >= REC_THRESHOLDS.winnable) return "Secure now";
    if (winPct >= REC_THRESHOLDS.contested) return "Go all-in";
    return "Swing";
  }
  return winPct < REC_THRESHOLDS.contested ? "Drop target" : "Reduce";
}

function buildReason(
  stars: number,
  position: string,
  group: GroupKey,
  need: { need: number; status: Status },
  you: number,
  topRival: number,
  dev: string,
): string {
  const needPhrase =
    need.need >= 0.8
      ? `fills a ${need.status.toLowerCase()} need at ${group}`
      : need.need >= 0.5
        ? `adds depth at ${group}`
        : `${group} is already well-stocked`;
  const race =
    you >= topRival
      ? `you lead ${you}–${topRival} in influence`
      : `you trail ${you}–${topRival} and would need to close ground`;
  const devPhrase =
    dev === "College_Star" ? ", and carries a blue-chip development trait" : dev === "College_Impact" ? ", with a strong development trait" : "";
  return `A ${stars || "?"}★ ${position} who ${needPhrase}; ${race}${devPhrase}.`;
}

const EMPTY: RecruitingBoard = { onBoard: 0, hoursTotal: 0, hoursAssigned: 0, recruits: [] };

/**
 * Rank the recruits on the user's board by program value. Reads the user's
 * UserRecruitTarget rows (the board), resolves each to its Recruit + Player
 * attributes and its top-school influence, and scores talent × need × commit ×
 * development. Returns an empty board (rather than throwing) if the recruiting
 * tables aren't present.
 */
/** The user's board targets in the on-screen board order — the RecruitingBoard's
 *  Recruits[] array (the ordered list reordering rewrites). Falls back to the table
 *  row order when that array isn't resolvable (e.g. a JSON export without it). */
function boardTargets(provider: RecordProvider): Row[] {
  try {
    const teamRow = findUserTeamRow(provider.records(TEAM_UID));
    const board = teamRow ? provider.refRecord(teamRow["RecruitingBoard"]) : null;
    const arr = board ? provider.refRecord(board["Recruits"]) : null;
    if (arr) {
      const slots = Object.keys(arr)
        .filter((k) => /^RecruitTarget\d+$/.test(k))
        .sort((a, b) => Number(a.slice(13)) - Number(b.slice(13)));
      const ordered: Row[] = [];
      for (const slot of slots) {
        const t = provider.refRecord(arr[slot]);
        if (t && t["Recruit"]) ordered.push(t);
      }
      if (ordered.length > 0) return ordered;
    }
  } catch {
    /* fall through to the table row order */
  }
  return provider.records(USER_TARGET_UID);
}

export function analyzeRecruiting(provider: RecordProvider, groups: GroupSignal[]): RecruitingBoard {
  let targets: Row[];
  try {
    targets = boardTargets(provider);
  } catch {
    return EMPTY;
  }

  const teamRows = provider.records(TEAM_UID);
  const userTeamIndex = findUserTeam(teamRows).teamIndex;
  const nameByIndex = new Map<number, string>();
  for (const r of teamRows) nameByIndex.set(num(r["TeamIndex"]), str(r["DisplayName"] ?? r["LongName"]));
  const boardRow = provider.refRecord(findUserTeamRow(teamRows)["RecruitingBoard"]);
  const hoursTotal = num(boardRow?.["RecruitingHoursTotal"]);
  const hoursAssigned = num(boardRow?.["RecruitingHoursAssigned"]);

  if (targets.length === 0) return { ...EMPTY, hoursTotal, hoursAssigned };

  const need = needByGroup(groups);
  const board: RecruitView[] = [];

  for (const [boardIndex, target] of targets.entries()) {
    const rec = provider.refRecord(target["Recruit"]);
    if (!rec) continue;
    const player = provider.refRecord(rec["Player"]);
    if (!player) continue;

    const position = str(player["Position"]);
    const group = POSITION_TO_GROUP[position];
    if (!group) continue;

    // The user's influence is authoritative on the board target; the leading
    // rival comes from the recruit's top-school records.
    const you = num(target["ProspectInfluenceTotal"]);
    const youLastWeek = num(target["ProspectInfluenceTotalLastWeek"]);
    let topRival = 0;
    let topRivalName = "";
    const rivalInfluences: number[] = [];
    const arr = provider.refRecord(rec["TopSchoolsList"]);
    if (arr) {
      for (const slot of ARRAY_SLOTS) {
        const school = provider.refRecord(arr[slot]);
        if (!school) continue;
        const tid = num(school["TeamId"]);
        if (tid === userTeamIndex) continue;
        const inf = num(school["TeamInfluence"]);
        rivalInfluences.push(inf);
        if (inf > topRival) {
          topRival = inf;
          topRivalName = nameByIndex.get(tid) ?? "";
        }
      }
    }
    // The user's rank among the prospect's schools + week-over-week momentum: the
    // "how's this race going" signal the hours plan weights toward.
    const { rank, size: rankSize } = schoolRank(you, rivalInfluences);
    const momentum = momentumOf(you, youLastWeek);
    // The discrete actions already committed to this prospect (visits, influence
    // actions, pitch) + their total hours — the real "allocated" figure.
    const { allocatedHours, actions } = readRecruitActions(provider, target);

    const stars = parseStars(player["ProspectStarRating"]);
    const dev = str(player["TraitDevelopment"]);
    const overall = num(player["OverallRating"]);
    const stage = parseRecruitStage(rec["RecruitStage"]);
    const g = need[group] ?? { need: 0.5, status: "Adequate" as Status };

    const talent = talentFactor(stars, overall);
    // Win-share of the user's influence vs the leading rival. When neither side
    // has any influence yet (a brand-new, uncontested board target), the race is
    // undetermined — default to a neutral 0.5, not 0 (which would mislabel a fresh
    // target as "Drop" and over-size its NIL push).
    const contest = you + topRival;
    const commit = clamp01(contest > 0 ? you / contest : 0.5);
    const devV = devFactor(dev);

    const score = weightedGeomean([
      { v: talent, w: FACTOR_WEIGHTS.talent },
      { v: g.need, w: FACTOR_WEIGHTS.need },
      { v: commit, w: FACTOR_WEIGHTS.commit },
      { v: devV, w: FACTOR_WEIGHTS.dev },
    ]);
    const priority = Math.round(score * 100);
    const winPct = Math.round(commit * 100);

    board.push({
      name: [str(player["FirstName"]), str(player["LastName"])].filter(Boolean).join(" ") || "Unnamed Prospect",
      position,
      stars,
      overall,
      homeState: str(player["PLYR_HOME_STATE"]),
      pipeline: str(player["HomePipeline"]),
      nationalRank: num(rec["NationalRank"]),
      positionRank: num(rec["PositionRank"]),
      priority,
      winPct,
      needStatus: g.status,
      recommendation: labelFor(priority, winPct),
      reason: buildReason(stars, position, group, g, you, topRival, dev),
      factors: {
        talent: Math.round(talent * 100),
        need: Math.round(g.need * 100),
        commit: winPct,
        dev: Math.round(devV * 100),
      },
      influence: { you, topRival, topRivalName },
      rank,
      rankSize,
      momentum,
      allocatedHours,
      actions,
      hoursSpent: num(target["ProspectHoursSpentCurrent"]),
      scholarship: str(target["ScholarshipStatus"]),
      favorite: Boolean(target["IsFavorite"]),
      nil: assessTargetNil(
        num(target["NILExpectation"]),
        num(target["OriginalNILExpectation"]),
        num(target["CurrentNILOffer"]),
      ),
      suggestedNil: { amount: 0, pct: 0, tag: "none" }, // filled in by suggestBoardNil once the budget is known
      stage,
      stageLabel: funnelStageLabel(stage),
      flip: flipGuidance(stage, you >= topRival),
      boardIndex,
    });
  }

  board.sort((a, b) => b.priority - a.priority || b.winPct - a.winPct);
  return { onBoard: board.length, hoursTotal, hoursAssigned, recruits: board };
}
