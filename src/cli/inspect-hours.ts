import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow, findUserTeam } from "../domain/normalize-team.js";
import type { Row } from "../parser/load-table.js";

// Probe the real recruiting-HOURS economy before reworking the allocator:
// what fields the user's RecruitingBoard row carries (total / assigned / max /
// remaining / points), and per-target hours spent. "lets not guess."
//   npx tsx src/cli/inspect-hours.ts "<save path>"

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-hours <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const keysOf = (row: Row): string[] => Object.keys(row).filter((k) => !k.startsWith("_"));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const teamRows = provider.records(TEAM_UID);
  const teamRow = findUserTeamRow(teamRows);
  console.log(`user team: ${str(teamRow["DisplayName"])} (idx ${findUserTeam(teamRows).teamIndex})`);

  const board = provider.refRecord(teamRow["RecruitingBoard"]);
  if (!board) { console.log("no RecruitingBoard row resolved"); return; }
  console.log(`\n=== RecruitingBoard row — ALL fields ===`);
  for (const k of keysOf(board).sort()) {
    if (/^[01]{32}$/.test(str(board[k]))) continue; // skip raw refs
    console.log(`  ${k.padEnd(34)} = ${str(board[k]).slice(0, 50)}`);
  }
  console.log(`\n  hours-like fields:`);
  for (const k of keysOf(board).filter((k) => /hour|point|budget|week|remain|max|assign|total|spent|avail/i.test(k))) {
    console.log(`  ${k.padEnd(34)} = ${str(board[k])}`);
  }

  const targets = provider.records(USER_TARGET_UID);
  console.log(`\n=== UserRecruitTarget — hours-like fields (first target) ===`);
  if (targets.length) {
    const t = targets[0];
    for (const k of keysOf(t).filter((k) => /hour|point|spent|week|budget|activit/i.test(k))) {
      console.log(`  ${k.padEnd(34)} = ${str(t[k])}`);
    }
    console.log(`\n  per-target ProspectHoursSpentCurrent (all ${targets.length}):`);
    let sum = 0;
    for (const tt of targets) {
      const rec = provider.refRecord(tt["Recruit"]);
      const player = rec ? provider.refRecord(rec["Player"]) : null;
      const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
      const spent = Number(tt["ProspectHoursSpentCurrent"]) || 0;
      sum += spent;
      console.log(`    ${name.padEnd(24)} spent=${str(tt["ProspectHoursSpentCurrent"])}  scholarship=${str(tt["ScholarshipStatus"])}`);
    }
    console.log(`  SUM ProspectHoursSpentCurrent = ${sum}`);
  }
}

main().catch((e) => { console.error("hours probe failed:", e); process.exit(1); });
