import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { analyzeRecruiting, parseRecruitStage } from "../analytics/recruiting.js";
import type { Row } from "../parser/load-table.js";

// Probe the funnel STAGE that should gate pitches (Soft/Hard Sell unlock at Top 5).
// Cross-check RecruitStage vs who actually has visits/offers, so gating uses the
// right signal. "lets not guess."
//   npx tsx src/cli/inspect-stages.ts "<save path>"

const USER_TARGET_UID = 3987156317;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-stages <save>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const board = analyzeRecruiting(provider, []);
  const targets = provider.records(USER_TARGET_UID);
  const stageByName = new Map<string, string>();
  for (const t of targets) {
    const rec = provider.refRecord(t["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
    stageByName.set(name, `${str(rec?.["RecruitStage"])} | ${str(t["ScholarshipStatus"])}`);
  }
  console.log("=== board: parsed stage · raw RecruitStage | scholarship · allocated ===");
  for (const r of board.recruits) {
    console.log(`  ${r.name.padEnd(22)} stage=${r.stage.padEnd(8)} raw=${(stageByName.get(r.name) ?? "").padEnd(22)} allocated=${r.allocatedHours}h`);
  }
}

main().catch((e) => { console.error("stages probe failed:", e); process.exit(1); });
