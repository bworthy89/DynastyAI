import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { analyzeFromProvider } from "../analytics/engine.js";
import { analyzeRecruiting } from "../analytics/recruiting.js";
import { allocateHours } from "../analytics/gm-plan.js";

// Eyeball the weekly hours plan (returned/sticky split + spread recommendations).
//   npx tsx src/cli/inspect-hoursplan.ts "<save path>"

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-hoursplan <save>"); process.exit(1); }

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const analysis = analyzeFromProvider(provider);
  const board = analyzeRecruiting(provider, analysis.groups);
  const h = allocateHours(board);

  console.log(`Pool ${h.pool} · locked(sticky) ${h.stickyCommitted} · returned ${h.returnedFreed} · FREE ${h.available}`);
  console.log(`Recommended this week: ${h.recommendTotal}h  (must be ≤ free ${h.available})\n`);
  console.log(`  ${"RECRUIT".padEnd(20)} PRI WIN%  RECOMMENDED           ACTIVE`);
  for (const a of h.allocations) {
    const rec = a.recommendLabel ? `${a.recommendLabel} ${a.recommendHours}h` : `— (${a.recommendNote})`;
    const active = a.activeActions.length ? a.activeActions.join(", ") : "";
    console.log(`  ${a.name.padEnd(20)} ${String(a.priority).padStart(3)} ${String(a.winPct).padStart(3)}%  ${rec.padEnd(22)}${active}`);
  }
}

main().catch((e) => { console.error("hours-plan probe failed:", e); process.exit(1); });
