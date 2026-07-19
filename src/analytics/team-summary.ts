import type { RosterAnalysis } from "./engine.js";
import type { RecruitingBoard } from "./recruiting.js";
import { GROUP_NAMES, POSITION_TO_GROUP, STATUS_BANDS, type GroupKey, type Status } from "./config.js";
import { IMMEDIATE_NEED } from "./gm-config.js";

// Team Summary — roll the ten position groups up into the three units (Offense,
// Defense, Special Teams) plus a recruiting "Class Pulse", each attention-colored
// by health. Unit health is the average of its groups' scores mapped back through
// the same status bands the health engine uses; the Class Pulse reads how well
// the recruiting board covers the roster's actual needs.

export type UnitKey = "offense" | "defense" | "specialTeams";

export interface UnitView {
  key: UnitKey;
  name: string;
  status: Status;
  score: number; // 0..100, average of member groups
  neediest: { group: string; status: Status } | null; // weakest member group
}

export interface ClassPulse {
  status: Status;
  needsCovered: number; // need groups with a board target
  needsTotal: number; // need groups (thin/critical now or projected)
  boardSize: number;
}

export interface TeamSummary {
  units: UnitView[];
  classPulse: ClassPulse;
}

const UNITS: { key: UnitKey; name: string; groups: GroupKey[] }[] = [
  { key: "offense", name: "Offense", groups: ["QB", "RB", "WR", "TE", "OL"] },
  { key: "defense", name: "Defense", groups: ["DL", "LB", "CB", "S"] },
  { key: "specialTeams", name: "Special Teams", groups: ["ST"] },
];

/** Map a 0..100 score back to a status band (same bands the health engine uses). */
function statusFromScore(score: number): Status {
  for (const b of STATUS_BANDS) if (score >= b.min) return b.status;
  return "Critical";
}

interface GroupLike {
  group: string;
  score: number;
  status: Status;
  windows: { plusTwo: Status };
}

export function buildTeamSummary(analysis: RosterAnalysis, board: RecruitingBoard): TeamSummary {
  const groups = analysis.groups as unknown as GroupLike[];
  const byGroup = new Map(groups.map((g) => [g.group, g]));

  const units: UnitView[] = UNITS.map((u) => {
    const members = u.groups.map((k) => byGroup.get(k)).filter((g): g is GroupLike => !!g);
    const score = members.length ? Math.round(members.reduce((s, g) => s + g.score, 0) / members.length) : 0;
    const weakest = members.slice().sort((a, b) => a.score - b.score)[0];
    return {
      key: u.key,
      name: u.name,
      status: statusFromScore(score),
      score,
      neediest: weakest ? { group: GROUP_NAMES[weakest.group as GroupKey] ?? weakest.group, status: weakest.status } : null,
    };
  });

  // Class Pulse: of the groups that need help (thin/critical now or projected),
  // how many does the recruiting board have a target for?
  const needGroups = groups.filter((g) => IMMEDIATE_NEED.has(g.status) || IMMEDIATE_NEED.has(g.windows.plusTwo));
  const boardGroups = new Set(board.recruits.map((r) => POSITION_TO_GROUP[r.position]).filter(Boolean));
  const needsCovered = needGroups.filter((g) => boardGroups.has(g.group as GroupKey)).length;
  const needsTotal = needGroups.length;
  const ratio = needsTotal === 0 ? 1 : needsCovered / needsTotal;
  const status: Status = needsTotal === 0 || ratio >= 0.75 ? "Good" : ratio >= 0.5 ? "Adequate" : ratio >= 0.25 ? "Thin" : "Critical";

  return { units, classPulse: { status, needsCovered, needsTotal, boardSize: board.recruits.length } };
}
