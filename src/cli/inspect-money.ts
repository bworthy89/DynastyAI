import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { analyzeFromProvider } from "../analytics/engine.js";
import { analyzeRecruiting, suggestBoardNil } from "../analytics/recruiting.js";
import { buildBoardPlan } from "../analytics/board-composition.js";
import { buildGmPlan, recruitNilBudget } from "../analytics/gm-plan.js";

// Eyeball the money rail: Dynasty-Points envelope (L2) + recruit-NIL channel split
// (L5, HS vs portal) + the funded per-target offers.
//   npx tsx src/cli/inspect-money.ts "<save path>"

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-money <save>"); process.exit(1); }

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const analysis = analyzeFromProvider(provider);
  const board = analyzeRecruiting(provider, analysis.groups);
  const nilPlan = suggestBoardNil(board.recruits, recruitNilBudget(analysis.blueprint));
  board.recruits.forEach((r, i) => { r.suggestedNil = nilPlan.suggestions[i]; });

  const bp = buildBoardPlan(analysis.groups.flatMap((g) => g.players));
  const plan = buildGmPlan(provider, analysis, board, { hsTotal: bp.hsTotal, portalTotal: bp.portalTotal });
  const n = plan.nil;

  console.log(`\nBUDGET ENVELOPE (L2)`);
  console.log(`  total ${n.budget.total} · available ${n.budget.available} · committed ${n.budget.committed}`);
  console.log(`  committed = facilities ${n.budget.breakdown.facilityMaintenance} + roster-NIL ${n.budget.breakdown.rosterNil} + recruit-NIL ${n.budget.breakdown.recruitNil}`);

  console.log(`\nRECRUIT-NIL POOL (L3) = ${n.recruitBudget}`);
  console.log(`  CHANNEL SPLIT (L5): HS ${n.hsNil} · Portal ${n.portalNil}   (board demand hs ${bp.hsTotal} / portal ${bp.portalTotal})`);
  console.log(`  suggested ${n.recruitSuggested} across ${n.recruitFunded} funded targets`);

  console.log(`\nOFFERS`);
  for (const o of n.offers) console.log(`  ${o.position.padEnd(4)} ${o.name.padEnd(22)} ${String(o.amount).padStart(5)}  ${o.tag}`);
}

main().catch((e) => { console.error("money probe failed:", e); process.exit(1); });
