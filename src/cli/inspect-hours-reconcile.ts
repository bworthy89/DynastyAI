import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { analyzeFromProvider } from "../analytics/engine.js";
import { analyzeRecruiting } from "../analytics/recruiting.js";
import { boardHoursSplit } from "../analytics/recruiting-hours.js";

// Reconcile the app's available-hours math against the game's own counters. The app
// uses available = pool − sticky; the game tracks RecruitingHoursTotal/Assigned/
// Processed. Show both + every active action so we can see which is right.
//   npx tsx src/cli/inspect-hours-reconcile.ts "<save path>"

const TEAM_UID = 3359508968;
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-hours-reconcile <save>"); process.exit(1); }

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const teamRow = findUserTeamRow(provider.records(TEAM_UID));
  const board = provider.refRecord(teamRow["RecruitingBoard"]);
  const total = num(board?.["RecruitingHoursTotal"]);
  const assigned = num(board?.["RecruitingHoursAssigned"]);
  const processed = num(board?.["RecruitingHoursProcessed"]);
  console.log(`GAME COUNTERS:  Total=${total}  Assigned=${assigned}  Processed=${processed}`);
  console.log(`  => Total − Assigned = ${total - assigned}   (the game's "hours left to assign")`);

  const analysis = analyzeFromProvider(provider);
  const rboard = analyzeRecruiting(provider, analysis.groups);
  const acts = rboard.recruits.flatMap((r) => r.actions ?? []);
  const split = boardHoursSplit(total, acts);
  console.log(`\nAPP MODEL:  pool=${split.pool}  sticky=${split.stickyCommitted}  returned=${split.returnedFreed}  available(pool−sticky)=${split.available}`);

  const sumAll = acts.reduce((s, a) => s + a.hours, 0);
  const sumOnCap = acts.reduce((s, a) => s + (a.offCap ? 0 : a.hours), 0);
  console.log(`\nSUM of active action hours:  all=${sumAll}   on-cap only=${sumOnCap}   off-cap(visits)=${sumAll - sumOnCap}`);

  console.log(`\nACTIVE ACTIONS per recruit:`);
  for (const r of rboard.recruits) {
    const a = (r.actions ?? []).map((x) => `${x.label} ${x.hours}h${x.offCap ? "·off-cap" : ""}`).join(", ");
    if (a) console.log(`  ${r.name.padEnd(20)} ${a}`);
  }
}

main().catch((e) => { console.error("hours-reconcile probe failed:", e); process.exit(1); });
