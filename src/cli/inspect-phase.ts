import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { analyzeFromProvider } from "../analytics/engine.js";
import { classifyNilPhase } from "../analytics/gm-plan.js";
import { analyzeRecruiting } from "../analytics/recruiting.js";
import { buildTeamSummary } from "../analytics/team-summary.js";
import { findUserTeamRow } from "../domain/normalize-team.js";

// Why is this program classified rebuild/ascending/contender? Dump the roster
// grades that feed classifyNilPhase, plus the team's national context.
//   npx tsx src/cli/inspect-phase.ts "<save path>"

const TEAM_UID = 3359508968;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-phase <save>"); process.exit(1); }

const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const str = (v: unknown): string => (v == null ? "" : String(v));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const analysis = analyzeFromProvider(provider);
  const t = findUserTeamRow(provider.records(TEAM_UID));
  const { phase, tilt } = classifyNilPhase(analysis, { ovr: num(t["TEAM_RATINGOVR"]), rank: num(t["MediaPoll_CurrentRank"]) });

  console.log(`${analysis.team} · ${analysis.stage} · Wk ${analysis.week}`);
  console.log(`\nPHASE = ${phase.toUpperCase()}  (NIL tilt: ${tilt})\n`);

  const STRONG = new Set(["Elite", "Good"]);
  const WEAK = new Set(["Critical", "Thin"]);
  let strong = 0, weak = 0;
  for (const g of analysis.groups) {
    const mark = STRONG.has(g.status) ? "STRONG" : WEAK.has(g.status) ? "weak" : "";
    if (STRONG.has(g.status)) strong++; else if (WEAK.has(g.status)) weak++;
    console.log(`  ${g.group.padEnd(4)} ${g.status.padEnd(9)} ${mark}`);
  }
  console.log(`\nstrong=${strong}  weak=${weak}  net=${strong - weak}  → net>=2 contender / <=-2 rebuild / else ascending`);

  console.log(`\nNational context (gates the contender phase):`);
  console.log(`  TeamPrestige=${num(t["TeamPrestige"])}  PrestigeRank=${num(t["PrestigeRank"])}  MediaPoll=#${num(t["MediaPoll_CurrentRank"]) || "NR"}  CFP=#${num(t["CFPPoll_CurrentRank"]) || "NR"}  TEAM_RATINGOVR=${num(t["TEAM_RATINGOVR"])}  TopClassRank=#${num(t["TopClassRank"]) || "NR"}`);
  console.log(`  record: conf ${num(t["ConfWin"])}-${num(t["ConfLoss"])}, streak ${num(t["SeasonWinLossStreak"])}`);

  const board = analyzeRecruiting(provider, analysis.groups);
  const summary = buildTeamSummary(analysis, board);
  console.log(`\nTeam Summary:`);
  for (const u of summary.units) {
    console.log(`  ${u.name.padEnd(14)} ${u.status.padEnd(9)} (score ${u.score})${u.neediest ? `  watch ${u.neediest.group} (${u.neediest.status})` : ""}`);
  }
  const cp = summary.classPulse;
  console.log(`  ${"Class Pulse".padEnd(14)} ${cp.status.padEnd(9)} (${cp.needsCovered}/${cp.needsTotal} needs on board, ${cp.boardSize} targets)`);
}

main().catch((e) => { console.error("phase probe failed:", e); process.exit(1); });
