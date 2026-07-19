import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { analyzeRecruiting, suggestBoardNil } from "../analytics/recruiting.js";
import { analyzeFromProvider } from "../analytics/engine.js";
import { buildGmPlan, recruitNilBudget } from "../analytics/gm-plan.js";
import type { Row } from "../parser/load-table.js";

// Schema probe: open a real CFB27 save and dump the recruiting field names +
// enum values we've been assuming (RecruitStage, NIL fields), so the War Room
// parsers match the file instead of guessing. Throwaway dev utility.
//   npx tsx src/cli/inspect-recruits.ts "C:\path\to\save"

const RECRUIT_UID = 1873209313;
const USER_TARGET_UID = 3987156317;

const savePath = process.argv[2];
if (!savePath) {
  console.error('Usage: npx tsx src/cli/inspect-recruits.ts "<path-to-save-file>"');
  process.exit(1);
}

const str = (v: unknown): string => (v == null ? "" : String(v));

function fieldsMatching(row: Row, re: RegExp): string[] {
  return Object.keys(row).filter((k) => !k.startsWith("_") && re.test(k));
}

/** Distinct values (with counts) of one field across rows. */
function distinct(rows: Row[], field: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    if (!(field in r)) continue;
    const v = str(r[field]);
    m.set(v, (m.get(v) ?? 0) + 1);
  }
  return m;
}

function printDistinct(label: string, m: Map<string, number>): void {
  const entries = [...m.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`\n  ${label} — ${entries.length} distinct:`);
  for (const [v, n] of entries.slice(0, 25)) console.log(`    ${String(n).padStart(5)} × ${v || "(empty)"}`);
}

async function main() {
  const provider = await franchiseSaveProvider(savePath);

  const recruits = provider.records(RECRUIT_UID);
  console.log(`\n=== Recruit table (uid ${RECRUIT_UID}) — ${recruits.length} rows ===`);
  if (recruits.length) {
    const sample = recruits.find((r) => !r._isEmpty) ?? recruits[0];
    console.log("  ALL fields:", Object.keys(sample).filter((k) => !k.startsWith("_")).join(", "));
    const stageish = fieldsMatching(sample, /stage|commit|interest|status|lean/i);
    console.log("\n  stage/commit-like fields:", stageish.join(", ") || "(none)");
    for (const f of stageish) printDistinct(f, distinct(recruits, f));
  }

  const targets = provider.records(USER_TARGET_UID);
  console.log(`\n\n=== UserRecruitTarget (uid ${USER_TARGET_UID}) — ${targets.length} rows (your board) ===`);
  if (targets.length) {
    const sample = targets[0];
    console.log("  ALL fields:", Object.keys(sample).filter((k) => !k.startsWith("_")).join(", "));
    const nilish = fieldsMatching(sample, /nil|offer|expect|scholar|commit|hours|influence|favorite/i);
    console.log("\n  NIL/offer-like fields:", nilish.join(", ") || "(none)");
    console.log("\n  Per-target values (first 15):");
    for (const t of targets.slice(0, 15)) {
      const rec = provider.refRecord(t["Recruit"]);
      const player = rec ? provider.refRecord(rec["Player"]) : null;
      const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
      const vals = nilish.map((f) => `${f}=${str(t[f])}`).join("  ");
      const recStage = rec ? fieldsMatching(rec, /stage|commit|lean/i).map((f) => `${f}=${str(rec[f])}`).join(" ") : "";
      console.log(`    ${name.padEnd(22)} ${vals}   |recruit: ${recStage}`);
    }
  }

  // Exercise the REAL production path on live data: parseRecruitStage + assessTargetNil.
  console.log("\n\n=== analyzeRecruiting() output — the actual RecruitView board ===");
  const board = analyzeRecruiting(provider, []);
  const DEMO_BUDGET = 800;
  const nil = suggestBoardNil(board.recruits, DEMO_BUDGET);
  board.recruits.forEach((r, i) => (r.suggestedNil = nil.suggestions[i]));
  console.log(`  onBoard=${board.onBoard}  hoursTotal=${board.hoursTotal}  |  NIL suggestions @ budget ${DEMO_BUDGET}: total=${nil.total} funded=${nil.funded}`);
  for (const r of board.recruits) {
    const acts = r.actions.map((a) => `${a.label}(${a.hours}h)`).join(", ") || "—";
    console.log(
      `    ${r.position.padStart(3)} ${r.name.padEnd(22)} pri ${String(r.priority).padStart(3)} win ${String(r.winPct).padStart(3)}%  allocated=${String(r.allocatedHours).padStart(3)}h [${acts}]`,
    );
  }

  // Full GM plan — the dashboard data (real budget, real transfers).
  console.log("\n\n=== buildGmPlan() — the GM dashboard data ===");
  const analysis = analyzeFromProvider(provider);
  const gmBoard = analyzeRecruiting(provider, analysis.groups);
  const budget = recruitNilBudget(analysis.blueprint);
  const gmNil = suggestBoardNil(gmBoard.recruits, budget);
  gmBoard.recruits.forEach((r, i) => (r.suggestedNil = gmNil.suggestions[i]));
  const plan = buildGmPlan(provider, analysis, gmBoard);
  console.log(`  NIL phase=${plan.nil.phase} tilt=${plan.nil.tilt}`);
  console.log(`  Recruit NIL: ${plan.nil.recruitSuggested} / ${plan.nil.recruitBudget} pts, ${plan.nil.recruitFunded} funded  |  Roster NIL budget: ${plan.nil.rosterBudget}`);
  console.log("  Top offers:");
  for (const o of plan.nil.offers) console.log(`     ${o.position.padStart(3)} ${o.name.padEnd(22)} ${o.amount} (${o.tag})`);
  console.log(`  Transfers (${plan.recruitingClass.totalTransfers}):`);
  for (const t of plan.recruitingClass.transfers) console.log(`     ${t.group.padEnd(18)} ×${t.count}  — ${t.reason}`);

  const h = plan.hours;
  console.log(`\n=== Recruiting HOURS plan (discrete actions) ===`);
  console.log(`  pool=${h.total}  committed=${h.allocatedTotal}  recommended=${h.recommendTotal}  contestable=${h.contestable}`);
  for (const a of h.allocations) {
    const arrow = a.trend === "up" ? "▲" : a.trend === "down" ? "▼" : " ";
    const rank = a.rank > 0 ? `#${a.rank}/${a.rankSize}` : "—";
    const rec = a.recommendLabel ? `→ ${a.recommendLabel} (${a.recommendHours}h)` : a.recommendNote ? `(${a.recommendNote})` : "";
    const have = a.allocated > 0 ? `have ${a.activeActions.join(", ")}` : "";
    console.log(`    ${a.position.padStart(3)} ${a.name.padEnd(22)} ${rank.padStart(6)} ${arrow}  pri ${String(a.priority).padStart(3)}  ${rec.padEnd(28)} ${have}`);
  }
  console.log(`  PROSE: ${h.prose}`);

  console.log("\n  Dynasty Points allocation (exact):");
  const bp = analysis.blueprint;
  for (const l of bp.lines) console.log(`     ${l.label.padEnd(14)} ${String(l.points).padStart(5)} pts  (${l.pct}%)`);
  console.log(`     ${"TOTAL".padEnd(14)} ${String(bp.lines.reduce((s, l) => s + l.points, 0)).padStart(5)} / ${bp.remaining} remaining`);
  console.log(`  Call: ${bp.allocationCall}`);
}

main().catch((e) => {
  console.error("inspect failed:", e);
  process.exit(1);
});
