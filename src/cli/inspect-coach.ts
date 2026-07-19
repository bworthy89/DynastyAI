import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow, findUserTeam } from "../domain/normalize-team.js";
import { decodeRef } from "../parser/decode-ref.js";
import { analyzeCoach } from "../analytics/coach.js";

// Probe the USER-CONTROLLED head coach for the Coach Point advisor: points
// available, archetype/specialty, and where the talent-tree unlock state lives.
//   npx tsx src/cli/inspect-coach.ts "<save path>"

const TEAM_UID = 3359508968;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-coach <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const teamRows = provider.records(TEAM_UID);
  const teamRow = findUserTeamRow(teamRows);
  console.log(`user team: ${str(teamRow["DisplayName"])} (idx ${findUserTeam(teamRows).teamIndex})`);

  const coach = provider.refRecord(teamRow["HeadCoach"]);
  if (!coach) { console.log("no head coach resolved"); return; }

  const keys = Object.keys(coach).filter((k) => !k.startsWith("_"));
  const scalarish = keys.filter((k) => !/^[01]{32}$/.test(str(coach[k]))); // skip raw refs
  console.log(`\nUSER HEAD COACH — scalar fields:`);
  for (const k of scalarish) console.log(`  ${k.padEnd(34)} = ${str(coach[k]).slice(0, 60)}`);

  console.log(`\n  key refs (decoded tableId+row):`);
  for (const k of ["ActiveTalentTree", "SeasonalGoal", "TeamPhilosophy"]) {
    const d = decodeRef(str(coach[k]));
    console.log(`  ${k.padEnd(20)} raw=${str(coach[k])} → ${d ? `table ${d.tableId} row ${d.row}` : "empty/null"}`);
  }

  const a = analyzeCoach(provider, { program: str(teamRow["DisplayName"]), phase: "rebuild", focus: ["DL", "LB"] });
  console.log(`\n=== analyzeCoach() (phase=rebuild, focus=DL,LB) ===`);
  console.log(`  ${a.name} · ${a.archetype} · L${a.level} ${a.prestige} · user=${a.isUser} · newToProgram=${a.newToProgram}`);
  console.log(`  CoachPoints=${a.points}  trees=${a.trees.length} (unlocked ${a.unlockedTrees}, locked ${a.lockedTrees})  purchasable=${a.totalPurchasable}  spent=${a.totalSpent}`);
  console.log(`  activeTree=${a.activeTreeName ?? "?"}  tierCost=${a.activeTierCost ?? "?"}  flat=${a.activeTreeFlat}`);
  console.log(`  focusBranches=[${(a.focusBranches ?? []).join(", ")}]`);
  console.log(`  unlockPick=${a.unlockName ?? "?"}  req=${a.unlockReq ?? "?"}  cat=${a.unlockCategory ?? "?"}`);
  console.log(`  per-tree: ${a.trees.map((t) => `${t.unlocked ? "U" : "L"}${t.owned}o/${t.purchasable}p/${t.pointsSpent}sp`).join("  ")}`);
  console.log(`  REC: ${a.recommendation}`);
}

main().catch((e) => { console.error("coach probe failed:", e); process.exit(1); });
