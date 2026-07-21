import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";
import { findUserTeam } from "../domain/normalize-team.js";
import type { RecruitingBoard } from "./recruiting.js";

// A lean, JSON-serializable capture of one dynasty week — just the fields the
// Weekly Briefing needs to diff week-over-week. Stored in the app's own userData
// (never the game save). Keyed by (dynastyYear, week); the store keeps a rolling
// history per dynasty so the next open can detect what changed.

const PLAYER_UID = 1612938518;
const TEAM_UID = 3359508968;

export interface RecruitSnap {
  name: string;
  position: string;
  stars: number;
  you: number;
  rivalName: string;
  rivalInf: number;
  lead: boolean; // you were leading (you >= leading rival)
  priority: number;
  nationalRank: number;
  scholarship: string;
}

export interface PlayerSnap {
  name: string;
  position: string;
  overall: number;
  injured: boolean;
  seasonEnding: boolean;
}

export interface Snapshot {
  team: string;
  season: number;
  dynastyYear: number; // 0-based year index within this dynasty
  week: number;
  stage: string;
  label: string; // e.g. "Year 1 · Wk 0" — for display
  recruits: Record<string, RecruitSnap>;
  players: Record<string, PlayerSnap>;
  budgetRemaining: number;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));
const bool = (v: unknown): boolean => v === true || v === "true" || v === 1;

/** Stable identity for a recruit on the user's board (prospects carry no asset
 *  name until they sign, so name+position is the durable key within a board).
 *  National rank disambiguates two same-name, same-position prospects in one
 *  class; it's stable week-to-week and omitted (0) only when genuinely unknown. */
export const recruitKey = (name: string, position: string, nationalRank = 0): string =>
  (nationalRank > 0 ? `${position}|${name}|${nationalRank}` : `${position}|${name}`).toLowerCase();

// The real CFB27 InjuryStatus enum is Injured / Uninjured / EarlyReturn /
// Undiagnosed — only "Uninjured" means healthy (verified against the bundled
// schema; guarded in tests/parser/schema-guard.test.ts). An empty/unset status is
// also treated as healthy.
export const HEALTHY_INJURY_STATUSES = ["Uninjured"] as const;
const HEALTHY = new Set<string>(["", ...HEALTHY_INJURY_STATUSES.map((s) => s.toLowerCase())]);

export function playerInjured(p: Row): boolean {
  if (bool(p["IsInjuredReserve"])) return true;
  if (num(p["TotalInjuryDuration"]) > 0) return true;
  const st = str(p["InjuryStatus"]).toLowerCase();
  return st.length > 0 && !HEALTHY.has(st);
}

function playerSeasonEnding(p: Row): boolean {
  return num(p["CurrentYearSeasonEndingInjuryWeek"]) > 0 || bool(p["IsInjuredReserve"]);
}

interface SnapContext {
  team: string;
  season: number;
  dynastyYear: number;
  week: number;
  stage: string;
  budgetRemaining: number;
}

/** Build a snapshot from the current analysis, the recruiting board, and a direct
 *  pass over the user's roster for injury state (which the roster engine drops). */
export function extractSnapshot(provider: RecordProvider, ctx: SnapContext, board: RecruitingBoard): Snapshot {
  const recruits: Record<string, RecruitSnap> = {};
  for (const r of board.recruits) {
    recruits[recruitKey(r.name, r.position, r.nationalRank)] = {
      name: r.name,
      position: r.position,
      stars: r.stars,
      you: r.influence.you,
      rivalName: r.influence.topRivalName,
      rivalInf: r.influence.topRival,
      lead: r.influence.you >= r.influence.topRival,
      priority: r.priority,
      nationalRank: r.nationalRank,
      scholarship: r.scholarship,
    };
  }

  const players: Record<string, PlayerSnap> = {};
  try {
    const userIndex = findUserTeam(provider.records(TEAM_UID)).teamIndex;
    for (const p of provider.records(PLAYER_UID)) {
      if (num(p["TeamIndex"]) !== userIndex) continue;
      const name = [str(p["FirstName"]), str(p["LastName"])].filter(Boolean).join(" ");
      const key = str(p["PLYR_ASSETNAME"]) || `${name}|${str(p["Position"])}`;
      if (!key.trim()) continue;
      players[key] = {
        name,
        position: str(p["Position"]),
        overall: num(p["OverallRating"]),
        injured: playerInjured(p),
        seasonEnding: playerSeasonEnding(p),
      };
    }
  } catch {
    // No roster access (e.g. a JSON export without injury fields) — leave players empty.
  }

  return {
    team: ctx.team,
    season: ctx.season,
    dynastyYear: ctx.dynastyYear,
    week: ctx.week,
    stage: ctx.stage,
    label: `Year ${ctx.dynastyYear + 1} · Wk ${ctx.week}`,
    recruits,
    players,
    budgetRemaining: ctx.budgetRemaining,
  };
}

/** Chronological order key — later weeks (and later dynasty years) sort higher. */
export const snapOrder = (s: { dynastyYear: number; week: number }): number => s.dynastyYear * 1000 + s.week;

/** The latest stored snapshot strictly before `current` — the week we diff against. */
export function findPrior(history: Snapshot[], current: Snapshot): Snapshot | null {
  const cutoff = snapOrder(current);
  let best: Snapshot | null = null;
  for (const s of history) {
    if (snapOrder(s) >= cutoff) continue;
    if (!best || snapOrder(s) > snapOrder(best)) best = s;
  }
  return best;
}

/** Insert/replace `current` in the history (one entry per week), newest last,
 *  trimmed to the most recent `limit`. Pure — the caller persists the result. */
export function upsertSnapshot(history: Snapshot[], current: Snapshot, limit = 24): Snapshot[] {
  const order = snapOrder(current);
  const kept = history.filter((s) => snapOrder(s) !== order);
  kept.push(current);
  kept.sort((a, b) => snapOrder(a) - snapOrder(b));
  return kept.slice(-limit);
}
