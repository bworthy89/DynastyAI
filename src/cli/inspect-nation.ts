import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeam } from "../domain/normalize-team.js";

// Probe: is the "Around the Nation" data present in a preseason save? The polls
// and recruiting-class ranks live on the Team record; national stat leaders live
// in Season*Stats tables (likely empty until games are played). Read-only.
//   npx tsx src/cli/inspect-nation.ts "<save path>"

const TEAM_UID = 3359508968;

const savePath = process.argv[2];
if (!savePath) {
  console.error('Usage: npx tsx src/cli/inspect-nation.ts "<save path>"');
  process.exit(1);
}
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const str = (v: unknown): string => (v == null ? "" : String(v));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const teams = provider.records(TEAM_UID);
  const userIdx = findUserTeam(teams).teamIndex;

  const named = teams.map((t) => ({
    name: str(t["DisplayName"] ?? t["LongName"]),
    idx: num(t["TeamIndex"]),
    rank: num(t["MediaPoll_CurrentRank"]),
    last: num(t["MediaPoll_LastWeeksRank"]),
    cfp: num(t["CFPPoll_CurrentRank"]),
    classRank: num(t["TopClassRank"]),
    ovr: num(t["TEAM_RATINGOVR"]),
  }));

  const ranked = named.filter((t) => t.rank >= 1 && t.rank <= 25).sort((a, b) => a.rank - b.rank);
  console.log(`Media-poll ranked teams: ${ranked.length}\nMedia Poll Top 25:`);
  for (const t of ranked) {
    const mv = t.last > 0 ? t.last - t.rank : 0;
    console.log(`  #${String(t.rank).padStart(2)} ${t.name.padEnd(20)} last #${t.last || "NR"}  ${mv > 0 ? "up " + mv : mv < 0 ? "down " + -mv : "—"}  OVR ${t.ovr}`);
  }

  const me = named.find((t) => t.idx === userIdx);
  console.log(`\nYour team: ${me?.name} — media #${me?.rank}, CFP #${me?.cfp}, classRank #${me?.classRank}`);

  const classes = named.filter((t) => t.classRank >= 1 && t.classRank <= 25).sort((a, b) => a.classRank - b.classRank);
  console.log(`\nTop 25 recruiting classes (class-ranked teams: ${named.filter((t) => t.classRank > 0).length}):`);
  for (const t of classes.slice(0, 25)) console.log(`  #${String(t.classRank).padStart(2)} ${t.name}`);
}

main().catch((e) => { console.error("nation probe failed:", e); process.exit(1); });
