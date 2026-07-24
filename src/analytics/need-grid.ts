import type { Player } from "../domain/types.js";
import { GROUP_TARGETS, type GroupKey, type Status } from "./config.js";
import { groupRoster } from "./position-groups.js";
import { groupHealth } from "./health.js";
import { advanceYear } from "./projection.js";
import { PROJECTION_YEARS, PORTAL_THROUGH_YEAR, CONFIDENCE_BY_YEAR, DRAFT_RISK_OVR, PORTAL_RISK, type Confidence } from "./need-grid-config.js";

// LAYER 1 — the deterministic Need-Grid. Projects each position group forward
// PROJECTION_YEARS by REUSING the roster engine's graduation (advanceYear) and
// scoring (groupHealth), then reads off the first year each group falls short and
// routes that hole to a recruiting channel by WHEN it opens. No randomness / I/O.
// See docs/plans/2026-07-19-recruiting-engine-redesign.md §3.
//
// NOTE: the projected DEPTH is graduation-only (advanceYear; no incoming recruits
// or OVR development yet — later refinements). Layered ON TOP, additively, is
// per-player attrition RISK (assessAttrition): current returners who may leave
// BEYOND graduation via NFL early-declare (draft) or the transfer portal. Risk is
// a flag on the side, not a change to the depth counts — the deficit still reads
// "the gap if you do nothing"; the risk says which returners might also walk.

const GROUP_ORDER: GroupKey[] = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "ST"];
const BELOW_ADEQUATE = new Set<Status>(["Thin", "Critical"]);

export type Channel = "portal" | "hs";

export interface NeedGridYear {
  year: number; // 1..PROJECTION_YEARS
  projectedDepth: number; // bodies in the group that year (current roster only)
  starterOvr: number; // best projected OVR in the group
  status: Status; // reused Critical..Elite band
  surplusDeficit: number; // projectedDepth − group target (negative = short)
  confidence: Confidence; // firm (yr1-2) → soft → speculative, decays with distance
  assumptions: string[]; // what the deficit is conditional on (REQUIRED, per spec)
}

export type RiskTier = "low" | "med" | "high";
export type RiskKind = "draft" | "portal";

/** A current-roster returner flagged as a departure risk BEYOND the graduation
 *  clock: an early NFL declaration (draft) or a playing-time transfer (portal).
 *  Deterministic + heuristic (§3); the real save fields (AbsoluteGoProChance /
 *  AbsoluteTransferChance, both -1 in preseason) can slot in behind this seam. */
export interface AtRiskPlayer {
  playerId: number; // Player.row (stable within a save)
  name: string;
  group: GroupKey;
  kind: RiskKind;
  leaveRisk: RiskTier;
  reason: string;
  yearsOut: number; // projected years until the hole could open (1 = this offseason)
  suggestedChannel: Channel; // how to backfill an early departure
}

export interface NeedGridGroup {
  group: GroupKey;
  years: NeedGridYear[];
  firstNeedYear: number | null; // first year the group drops below Adequate
  channelHint: Channel | null; // portal (near-term) vs HS (later); null if no need
  atRisk: AtRiskPlayer[]; // current returners who may leave beyond graduation
}

/** Route a hole to a recruiting channel by the year it opens: near-term holes
 *  want immediate portal help, later holes want a HS recruit with dev runway. */
export function channelForYear(year: number | null): Channel | null {
  if (year == null) return null;
  return year <= PORTAL_THROUGH_YEAR ? "portal" : "hs";
}

function assumptionsFor(graduating: number, atRiskCount: number): string[] {
  const out = ["no incoming recruits or transfers modeled"];
  if (graduating > 0) out.push(`${graduating} player${graduating > 1 ? "s" : ""} lost to graduation`);
  if (atRiskCount > 0) out.push(`${atRiskCount} returner${atRiskCount > 1 ? "s" : ""} at elevated draft/portal risk`);
  return out;
}

const fullName = (p: Player): string => [p.firstName, p.lastName].filter(Boolean).join(" ") || "Player";

/** OVR band → draft (early-declare) risk tier, or null if not draft-worthy. */
function draftTier(overall: number): RiskTier | null {
  if (overall >= DRAFT_RISK_OVR.high) return "high";
  if (overall >= DRAFT_RISK_OVR.med) return "med";
  return null;
}

/**
 * Flag current-roster RETURNERS at elevated departure risk BEYOND graduation:
 *  - draft: a high-OVR junior who may declare for the NFL a year early;
 *  - portal: a usable player buried below the group's rotation (playing-time flight).
 * Seniors are excluded entirely — advanceYear already retires them, so their exit
 * is graduation, not *additional* attrition; excluding them also makes "buried"
 * measure next year's real competition (who's actually back). One risk per player;
 * draft dominates. Pure + deterministic (OVR-ranked, row-tiebroken).
 */
function assessAttrition(players: Player[], group: GroupKey): AtRiskPlayer[] {
  const target = GROUP_TARGETS[group].target;
  const returners = players.filter((p) => p.schoolYear !== "Senior");
  const ranked = [...returners].sort((a, b) => b.overall - a.overall || a.row - b.row);
  const out: AtRiskPlayer[] = [];
  ranked.forEach((p, idx) => {
    if (p.schoolYear === "Junior") {
      const tier = draftTier(p.overall);
      if (tier) {
        out.push({
          playerId: p.row, name: fullName(p), group, kind: "draft", leaveRisk: tier,
          reason: `${p.overall} OVR junior — NFL early-declare risk`, yearsOut: 1, suggestedChannel: "portal",
        });
        return; // one risk per player
      }
    }
    const buriedSpots = idx - (target - 1); // spots past the last rotation slot
    if (p.overall >= PORTAL_RISK.minOverall && buriedSpots >= PORTAL_RISK.buriedSpots.med) {
      const tier: RiskTier = buriedSpots >= PORTAL_RISK.buriedSpots.high ? "high" : "med";
      out.push({
        playerId: p.row, name: fullName(p), group, kind: "portal", leaveRisk: tier,
        reason: `${p.overall} OVR buried outside the ${group} rotation — portal flight risk`, yearsOut: 1, suggestedChannel: "portal",
      });
    }
  });
  return out;
}

/**
 * Build the 4-year need grid for a roster. Advances the whole roster once per
 * projected year (reusing advanceYear), scores each group per year (groupHealth),
 * and derives the first shortfall year + its channel.
 */
export function buildNeedGrid(roster: Player[]): NeedGridGroup[] {
  // Rosters at each future year; index 0 = current, index y = after y graduations.
  const yearly: Player[][] = [roster];
  for (let y = 1; y <= PROJECTION_YEARS; y++) yearly.push(advanceYear(yearly[y - 1]));
  const groupedByYear = yearly.map(groupRoster);

  return GROUP_ORDER.map((group) => {
    const target = GROUP_TARGETS[group].target;
    const nowCount = groupedByYear[0][group].length;
    const atRisk = assessAttrition(groupedByYear[0][group], group);
    const years: NeedGridYear[] = [];
    for (let y = 1; y <= PROJECTION_YEARS; y++) {
      const players = groupedByYear[y][group];
      const h = groupHealth(group, players);
      years.push({
        year: y,
        projectedDepth: h.count,
        starterOvr: h.topOverall,
        status: h.status,
        surplusDeficit: h.count - target,
        confidence: CONFIDENCE_BY_YEAR[y] ?? "speculative",
        assumptions: assumptionsFor(nowCount - h.count, atRisk.length),
      });
    }
    const firstNeedYear = years.find((yr) => BELOW_ADEQUATE.has(yr.status))?.year ?? null;
    return { group, years, firstNeedYear, channelHint: channelForYear(firstNeedYear), atRisk };
  });
}
