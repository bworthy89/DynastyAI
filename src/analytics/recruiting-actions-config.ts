// The CFB27 recruiting ACTION ECONOMY, consolidated into one documented config.
// Every value is tagged with confidence + source. Action hour-costs are game-code
// constants (NOT stored in the save) EXCEPT scout/offer/visit, which the journal
// reconciler self-verifies from real feedback entries. Verified against the web
// (collegefootball.gg, ClutchPoints, sell calc), the app journal, and a live
// Wk-2 Tulane save. See docs/plans/2026-07-19-recruiting-engine-redesign.md §2.
//
// NOTE: this file is the single source of truth for the action economy. The old
// gm-config hours constants (HOURS_PER_PROSPECT_CAP / VISIT_COST / MAX_VISITS /
// VISIT_*_FLOOR / HOURS_EVEN_BLEND) were retired in favor of PROSPECT_CAP / ACTIONS
// / HOURS_POOL here; gm-plan.ts reads PROSPECT_CAP.base for the per-prospect cap.

/** The discrete recruiting actions hours are spent on. CFB27's UI influence band is
 *  Social Media(5h) / DM the Player(10h) / Friends & Family(25h) / Send the House(50h).
 *  `dm` is stored under the Madden-lineage enum/field name `ContactHighSchoolCoaches`
 *  (value 6) — the old HS-coaches slot repurposed; there is no standalone Contact-HS-
 *  Coaches action in CFB27. */
export type RecruitAction =
  | "scout"
  | "offer"
  | "socialMedia"
  | "dm"
  | "friendsFamily"
  | "softSell"
  | "hardSell"
  | "sway"
  | "sendTheHouse"
  | "visit";

/** On week-advance the pool refreshes full and the game auto-repeats last week's
 *  plan. "returned" hours free up to redeploy; "sticky" ones stay applied until
 *  you change them. This split is the core of the weekly hours planner. */
export type HourBucket = "returned" | "sticky";

/** Funnel stage an action unlocks at. "any" = available from Discovery;
 *  "top5" = needs the recruit at Top 5 (visits also need a scholarship offered). */
export type ActionGate = "any" | "top5";

export type Confidence = "high" | "med" | "low";

export interface ActionSpec {
  hours: number; // weekly-pool hour cost
  bucket: HourBucket;
  gate: ActionGate;
  offCap?: boolean; // true = does NOT count against the per-prospect cap (visits)
  confidence: Confidence;
  source: string;
}

export const ACTIONS: Record<RecruitAction, ActionSpec> = {
  scout: { hours: 10, bucket: "returned", gate: "any", confidence: "med", source: "CFB25/26 baseline; journal 10s" },
  offer: { hours: 5, bucket: "returned", gate: "any", confidence: "med", source: "guides; journal 5s; 5h returns weekly, entry logs 0h" },
  socialMedia: { hours: 5, bucket: "sticky", gate: "any", confidence: "high", source: "EZG CFB27; live GenericHoursAction_First=5h" },
  dm: { hours: 10, bucket: "sticky", gate: "any", confidence: "high", source: "live CFB27 recruiting screen: DM the Player = 10h; save field ContactHighSchoolCoaches (enum value 6)" },
  friendsFamily: { hours: 25, bucket: "sticky", gate: "any", confidence: "high", source: "ClutchPoints CFB27; live feedback entry 25h" },
  softSell: { hours: 20, bucket: "sticky", gate: "top5", confidence: "high", source: "CFB27 sell calc (~10/motivation)" },
  hardSell: { hours: 40, bucket: "sticky", gate: "top5", confidence: "high", source: "CFB27 sell calc" },
  sway: { hours: 30, bucket: "sticky", gate: "top5", confidence: "low", source: "CFB26 only; enum field, never save-readable" },
  sendTheHouse: { hours: 50, bucket: "sticky", gate: "any", confidence: "high", source: "3x CFB27 sources; journal 50s" },
  visit: { hours: 10, bucket: "returned", gate: "top5", offCap: true, confidence: "low", source: "ClutchPoints ~10h off-cap; live entry logs VisitRecruitsSchool=50h — reconciler settles" },
};

/** Human-readable action names for the UI + journal, keyed by action. The save's
 *  RecruitingActionType strings carry Madden-lineage internal names
 *  (GenericHoursAction_First, ContactHighSchoolCoaches, …); resolve those to a key
 *  via ACTION_TYPE_ALIASES, then to a clean label here. */
export const ACTION_LABELS: Record<RecruitAction, string> = {
  scout: "Scout",
  offer: "Scholarship",
  socialMedia: "Social Media",
  dm: "DM the Player",
  friendsFamily: "Friends & Family",
  softSell: "Soft Sell",
  hardSell: "Hard Sell",
  sway: "Sway",
  sendTheHouse: "Send the House",
  visit: "Visit",
};

/** Per-prospect weekly hour cap (binds the sticky bucket; visits are off-cap).
 *  70 with the Always Be Crootin' ability, which supersedes the scholarship bump. */
export const PROSPECT_CAP = { base: 50, withScholarship: 55, alwaysBeCrootin: 70 } as const;

/** Season-level count caps (ClutchPoints CFB27, explicit). */
export const BOARD_CAP = 35; // max board targets
export const SCHOLARSHIPS_PER_SEASON = 35;
export const VISITS_PER_WEEK = 4; // home-game / bye weekends only

/** Ceiling on how many targets the board planner recommends at a single position
 *  group in one class. Heuristic — OL/WR classes run larger, QB smaller; the
 *  35-board cap still bounds the whole class. */
export const MAX_TARGETS_PER_GROUP = 5;

/** The calendar window that sets the weekly pool size (three separate pools). */
export type HoursWindow = "preseason" | "inSeason" | "portal";

/** Weekly hours pool by Team Prestige star rating × window. collegefootball.gg,
 *  validated by the live Tulane save (2.5★ In-Season = 400). This is a FALLBACK /
 *  projection table — the app reads the live pool from
 *  RecruitingBoard.RecruitingHoursTotal when available. Preseason ≈ In-Season ×
 *  ~1.25 (scouting-only bonus); Portal is the largest. */
export const HOURS_POOL: { stars: number; preseason: number; inSeason: number; portal: number }[] = [
  { stars: 5.0, preseason: 1000, inSeason: 800, portal: 1200 },
  { stars: 4.5, preseason: 900, inSeason: 750, portal: 1075 },
  { stars: 4.0, preseason: 800, inSeason: 650, portal: 950 },
  { stars: 3.5, preseason: 700, inSeason: 550, portal: 850 },
  { stars: 3.0, preseason: 600, inSeason: 450, portal: 725 },
  { stars: 2.5, preseason: 500, inSeason: 400, portal: 600 },
  { stars: 2.0, preseason: 450, inSeason: 350, portal: 550 },
  { stars: 1.5, preseason: 400, inSeason: 300, portal: 475 },
  { stars: 1.0, preseason: 350, inSeason: 275, portal: 425 },
  { stars: 0.5, preseason: 300, inSeason: 250, portal: 350 },
  { stars: 0.0, preseason: 250, inSeason: 200, portal: 300 },
];

/** Letter-grade ordering for comparing My School grades (Aplus high → F low). */
export const GRADE_RANK: Record<string, number> = {
  Aplus: 13, A: 12, Aminus: 11, Bplus: 10, B: 9, Bminus: 8,
  Cplus: 7, C: 6, Cminus: 5, Dplus: 4, D: 3, Dminus: 2, F: 1,
};

/** Which Team-record letter-grade field backs each recruiting dealbreaker /
 *  motivation category. PARTIAL — only the four My School point-grades map
 *  cleanly today. ProximityToHome / PlayingTime are per-recruit; Championship-
 *  Contender / CoachPrestige / PlayingStyle / ProPotential aren't located yet, so
 *  they are intentionally absent (treated as "unknown → not gated"). */
export const DEALBREAKER_GRADE_FIELD: Record<string, string> = {
  ConferencePrestige: "ProgramPointsConferencePrestigeGrade",
  BrandExposure: "ProgramPointsBrandExposureGrade",
  StadiumAtmosphere: "ProgramPointsStadiumAtmosphereGrade",
  ProgramTraditions: "ProgramPointsProgramTraditionsGrade",
};

/** Below this grade in a recruit's dealbreaker category, flag him a dealbreaker
 *  risk (likely unsignable — don't spend). Heuristic; the real per-recruit
 *  minimum isn't exposed by the game. */
export const DEALBREAKER_MIN_GRADE = "Cminus";

/** A dealbreaker grade at/above this is "strong" — hard-selling it pays off;
 *  below it, favor Send the House. */
export const DEALBREAKER_STRONG_GRADE = "Bminus";

/** Hard-sell vs Send-the-House heuristic (13-pt grade scale, community-tested —
 *  NOT official EA). Sum the recruit's key motivation grades: >= hardSellAt → a
 *  hard sell pays off; <= sendHouseAt → grades too weak, favor Send the House. */
export const SELL_HEURISTIC = { hardSellAt: 21, sendHouseAt: 18 } as const;

/** Maps the save's `RecruitingActionType` strings (from feedback entries,
 *  lower-cased) to our action keys, so the journal reconciler can compare the
 *  game's real HoursSpent against the assumed costs above. Verified against a
 *  live Wk-2 Tulane save. */
export const ACTION_TYPE_ALIASES: Record<string, RecruitAction> = {
  scouting: "scout",
  offerscholarship: "offer",
  visitrecruitsschool: "visit",
  schedulevisit: "visit",
  contactfriendsandfamily: "friendsFamily",
  searchsocialmedia: "socialMedia",
  sendthehouse: "sendTheHouse",
  generichoursaction_first: "socialMedia",
  generichoursaction_last: "sendTheHouse", // enum: GenericHoursAction_Last === SendTheHouse (value 9)
  contacthighschoolcoaches: "dm", // Madden-lineage enum name for CFB27's "DM the Player" (value 6)
  softsell: "softSell",
  hardsell: "hardSell",
  sway: "sway",
};
