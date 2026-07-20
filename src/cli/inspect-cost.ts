import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { collectActionObservations } from "../analytics/recruiting.js";
import { reconcileActionCosts } from "../analytics/recruiting-actions.js";

// Eyeball the cost journal's inputs: this week's raw action observations from the
// save's feedback entries, and the reconciliation vs the assumed config costs.
//   npx tsx src/cli/inspect-cost.ts "<save path>"

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-cost <save>"); process.exit(1); }

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const obs = collectActionObservations(provider);

  console.log(`\nOBSERVATIONS THIS WEEK: ${obs.length}`);
  const byType = new Map<string, number>();
  for (const o of obs) { const k = `${o.type} ${o.hours}h`; byType.set(k, (byType.get(k) ?? 0) + 1); }
  for (const [k, n] of [...byType.entries()].sort()) console.log(`  ${k} ×${n}`);

  console.log(`\nRECONCILIATION (observed vs assumed):`);
  const recs = reconcileActionCosts(obs);
  if (recs.length === 0) console.log("  (nothing with hours > 0 to reconcile this week)");
  for (const r of recs) {
    console.log(`  ${r.action.padEnd(14)} observed ${String(r.observed).padStart(3)}h  assumed ${String(r.assumed).padStart(3)}h  ${r.agrees ? "OK" : "DIFF"}  (${r.samples} samples)`);
  }
}

main().catch((e) => { console.error("cost probe failed:", e); process.exit(1); });
