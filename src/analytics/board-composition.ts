import type { Player } from "../domain/types.js";
import type { GroupKey } from "./config.js";
import { advanceYear } from "./projection.js";
import { buildNeedGrid, type Channel } from "./need-grid.js";
import { ROSTER_LIMIT } from "./need-grid-config.js";
import { BOARD_CAP, MAX_TARGETS_PER_GROUP } from "./recruiting-actions-config.js";

// LAYER 5 — Board Composition: the "how many" rail. A separate output with its
// own unbuyable cap (35 board / 35 scholarships). Computed FIRST, because the
// count sizes the spread on the money + hours rails. Deterministic core here;
// the LLM later re-voices the counts + rationale within these caps.
// See docs/plans/2026-07-19-recruiting-engine-redesign.md §5.

export interface BoardSlot {
  group: GroupKey;
  channel: Channel; // portal (near-term hole) vs hs (later, develop)
  count: number; // targets to board at this group (1..MAX_TARGETS_PER_GROUP)
  needYear: number; // the year the group first falls short (priority: earlier = higher)
  reason: string;
}

export interface BoardPlan {
  returners: number; // roster still here next year
  openSpots: number; // 85 − returners = spots to fill this cycle
  classSize: number; // top-line target signees (= openSpots)
  boardTotal: number; // total targets on the board (≤ BOARD_CAP)
  hsTotal: number;
  portalTotal: number;
  slots: BoardSlot[]; // priority order (earliest need first), count ≥ 1
}

/**
 * Deterministic board composition from the Need-Grid + roster: size the class
 * from open roster spots, give each needy group a channel-routed target count
 * scaled by its shortfall, then enforce the 35-board cap by trimming the
 * lowest-priority targets. Valid-by-construction — never returns an over-cap board.
 */
export function buildBoardPlan(roster: Player[]): BoardPlan {
  const grid = buildNeedGrid(roster);
  const returners = advanceYear(roster).length;
  const openSpots = Math.max(0, ROSTER_LIMIT - returners);

  // Raw per-group slots, scaled by the shortfall at the first-need year.
  const raw = grid
    .filter((g) => g.firstNeedYear != null && g.channelHint != null)
    .map((g) => {
      const needYear = g.firstNeedYear as number;
      const year = g.years.find((y) => y.year === needYear);
      const shortfall = year ? Math.max(1, -year.surplusDeficit) : 1; // target − depth
      const count = Math.min(MAX_TARGETS_PER_GROUP, shortfall);
      const channel = g.channelHint as Channel;
      const where = channel === "portal" ? "portal (immediate impact)" : "high school (development runway)";
      return {
        group: g.group,
        channel,
        count,
        needYear,
        shortfall,
        reason: `${g.group} projects ${year?.status.toLowerCase() ?? "short"} by year ${needYear} → ${where}`,
      };
    })
    // Priority: earliest need first, then largest shortfall.
    .sort((a, b) => a.needYear - b.needYear || b.shortfall - a.shortfall);

  // Enforce the board cap by trimming COUNTS from the lowest-priority end, but
  // never below 1 — a broad board keeps a target at every needy position rather
  // than abandoning developmental (later-year, HS) needs to chase urgent ones.
  let total = raw.reduce((s, x) => s + x.count, 0);
  while (total > BOARD_CAP) {
    let trimmed = false;
    for (let i = raw.length - 1; i >= 0; i--) {
      if (raw[i].count > 1) {
        raw[i].count -= 1;
        total -= 1;
        trimmed = true;
        break;
      }
    }
    if (!trimmed) break; // every slot already at 1 (only possible with > cap groups)
  }

  const slots: BoardSlot[] = raw
    .filter((x) => x.count > 0)
    .map(({ shortfall: _shortfall, ...rest }) => rest);

  const hsTotal = slots.filter((s) => s.channel === "hs").reduce((s, x) => s + x.count, 0);
  const portalTotal = slots.filter((s) => s.channel === "portal").reduce((s, x) => s + x.count, 0);

  return { returners, openSpots, classSize: openSpots, boardTotal: hsTotal + portalTotal, hsTotal, portalTotal, slots };
}
