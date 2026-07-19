import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { analyzeFromProvider } from "../analytics/engine.js";
import { buildNeedGrid } from "../analytics/need-grid.js";
import { buildBoardPlan } from "../analytics/board-composition.js";
import { GROUP_NAMES, type GroupKey } from "../analytics/config.js";

// Eyeball the 4-year Need-Grid against a real roster (build step: wiring L1).
//   npx tsx src/cli/inspect-needgrid.ts "<save path>"

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-needgrid <save>"); process.exit(1); }

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const analysis = analyzeFromProvider(provider);
  const roster = analysis.groups.flatMap((g) => g.players);
  const grid = buildNeedGrid(roster);

  console.log(`${analysis.team} — 4-year Need-Grid (roster ${roster.length}, ${analysis.stage} Wk ${analysis.week})\n`);
  console.log(`  ${"GROUP".padEnd(16)} ${"now".padEnd(6)} Y1     Y2     Y3     Y4      first-need → channel`);
  for (const g of grid) {
    const nowStatus = analysis.groups.find((x) => x.group === g.group)?.status ?? "?";
    const traj = g.years.map((y) => `${y.status.slice(0, 4).padEnd(4)}${String(y.projectedDepth).padStart(2)}`).join(" ");
    const route = g.firstNeedYear ? `Y${g.firstNeedYear} → ${g.channelHint}` : "—";
    console.log(`  ${GROUP_NAMES[g.group as GroupKey].padEnd(16)} ${nowStatus.slice(0, 5).padEnd(6)} ${traj}   ${route}`);
  }

  const plan = buildBoardPlan(roster);
  console.log(`\nClass Plan — sign ~${plan.classSize} this cycle (${plan.openSpots} open spots) · ${plan.portalTotal} portal + ${plan.hsTotal} HS · board ${plan.boardTotal}/35`);
  for (const s of plan.slots) {
    console.log(`  ${GROUP_NAMES[s.group].padEnd(16)} ${s.channel.padEnd(6)} ×${s.count}  (need Yr ${s.needYear})`);
  }
}

main().catch((e) => { console.error("need-grid probe failed:", e); process.exit(1); });
