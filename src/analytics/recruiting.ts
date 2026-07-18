import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeam, findUserTeamRow } from "../domain/normalize-team.js";
import { POSITION_TO_GROUP, type GroupKey, type Status } from "./config.js";
import {
  FACTOR_WEIGHTS,
  FACTOR_FLOOR,
  DEV_VALUE,
  NEED_BY_STATUS,
  REC_THRESHOLDS,
} from "./recruiting-config.js";

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317; // UserRecruitTarget — the user's board targets
const ARRAY_SLOTS = Array.from({ length: 10 }, (_, i) => `ProspectTargetSchool${i}`);
const STATUS_RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };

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
  hoursSpent: number; // recruiting hours assigned to this target (in-season)
  scholarship: string; // ScholarshipStatus (None / Offered / Committed…)
  favorite: boolean;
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
export function analyzeRecruiting(provider: RecordProvider, groups: GroupSignal[]): RecruitingBoard {
  let targets: Row[];
  try {
    targets = provider.records(USER_TARGET_UID);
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

  for (const target of targets) {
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
    let topRival = 0;
    let topRivalName = "";
    const arr = provider.refRecord(rec["TopSchoolsList"]);
    if (arr) {
      for (const slot of ARRAY_SLOTS) {
        const school = provider.refRecord(arr[slot]);
        if (!school) continue;
        const tid = num(school["TeamId"]);
        if (tid === userTeamIndex) continue;
        const inf = num(school["TeamInfluence"]);
        if (inf > topRival) {
          topRival = inf;
          topRivalName = nameByIndex.get(tid) ?? "";
        }
      }
    }

    const stars = parseStars(player["ProspectStarRating"]);
    const dev = str(player["TraitDevelopment"]);
    const overall = num(player["OverallRating"]);
    const g = need[group] ?? { need: 0.5, status: "Adequate" as Status };

    const talent = talentFactor(stars, overall);
    const commit = clamp01(you / (you + topRival || you || 1));
    const devV = DEV_VALUE[dev] ?? 0.4;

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
      hoursSpent: num(target["ProspectHoursSpentCurrent"]),
      scholarship: str(target["ScholarshipStatus"]),
      favorite: Boolean(target["IsFavorite"]),
    });
  }

  board.sort((a, b) => b.priority - a.priority || b.winPct - a.winPct);
  return { onBoard: board.length, hoursTotal, hoursAssigned, recruits: board };
}
