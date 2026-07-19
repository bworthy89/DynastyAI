import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeam } from "../domain/normalize-team.js";
import { analyzeSchedule } from "../analytics/schedule.js";

// Probe: resolve the user team's season schedule out of SeasonGame, so we know
// the real field shape (status, week type, scores, refs) before formalizing the
// schedule analytics. Read-only.
//   npx tsx src/cli/inspect-schedule.ts "<save path>"

const SEASON_GAME = 4049338978;
const TEAM_UID = 3359508968;

const savePath = process.argv[2];
if (!savePath) {
  console.error('Usage: npx tsx src/cli/inspect-schedule.ts "<save path>"');
  process.exit(1);
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const teamRows = provider.records(TEAM_UID);
  const userIdx = findUserTeam(teamRows).teamIndex;
  const nameByIdx = new Map<number, string>();
  for (const t of teamRows) nameByIdx.set(num(t["TeamIndex"]), str(t["DisplayName"] ?? t["LongName"]));
  console.log(`user team index = ${userIdx} (${nameByIdx.get(userIdx)})`);

  const games = provider.records(SEASON_GAME);
  console.log(`SeasonGame total records = ${games.length}`);

  const teamIndexOf = (ref: unknown): number => {
    const row = provider.refRecord(ref);
    return row ? num(row["TeamIndex"]) : -1;
  };

  const mine = games
    .map((g) => ({ g, home: teamIndexOf(g["HomeTeam"]), away: teamIndexOf(g["AwayTeam"]) }))
    .filter(({ home, away }) => home === userIdx || away === userIdx)
    .sort((a, b) => num(a.g["SeasonWeek"]) - num(b.g["SeasonWeek"]));

  console.log(`\nmy games = ${mine.length}\n`);
  // Show the distinct GameStatus / SeasonWeekType values across ALL games (enum discovery).
  const statuses = new Map<string, number>();
  const weekTypes = new Map<string, number>();
  for (const g of games) {
    statuses.set(str(g["GameStatus"]), (statuses.get(str(g["GameStatus"])) ?? 0) + 1);
    weekTypes.set(str(g["SeasonWeekType"]), (weekTypes.get(str(g["SeasonWeekType"])) ?? 0) + 1);
  }
  console.log("GameStatus values:", [...statuses.entries()].map(([k, n]) => `${k || "(empty)"}×${n}`).join(", "));
  console.log("SeasonWeekType values:", [...weekTypes.entries()].map(([k, n]) => `${k || "(empty)"}×${n}`).join(", "));

  const stadiumName = (ref: unknown): string => {
    const s = provider.refRecord(ref);
    return s ? str(s["Name"] ?? s["StadiumName"] ?? s["DisplayName"]) : "";
  };

  console.log("");
  for (const { g, home, away } of mine) {
    const isHome = home === userIdx;
    const opp = nameByIdx.get(isHome ? away : home) ?? "?";
    console.log(
      `  Wk${str(g["SeasonWeek"]).padStart(2)} [${str(g["SeasonWeekType"])}] ${isHome ? "vs" : "@ "} ${opp.padEnd(20)} ` +
        `status=${str(g["GameStatus"])} score ${num(g["HomeScore"])}-${num(g["AwayScore"])} ` +
        `net=${str(g["BroadcastNetwork"])} GoW=${str(g["IsGameOfTheWeek"])} @${stadiumName(g["Stadium"])}`,
    );
  }

  // The real analytics output — the Dynasty Hub schedule.
  const s = analyzeSchedule(provider);
  console.log(`\n=== analyzeSchedule() — ${s.team} (OVR ${s.teamOvr}, rank #${s.rank || "NR"}, ${s.record.wins}-${s.record.losses}, streak ${s.streak}) ===`);
  for (const gm of s.games) {
    const res = gm.played ? `${gm.result} ${gm.teamScore}-${gm.oppScore}` : `preview edge ${gm.preview.edge >= 0 ? "+" : ""}${gm.preview.edge} (OVR ${gm.preview.teamOvr} vs ${gm.preview.oppOvr}, opp #${gm.preview.oppRank || "NR"})`;
    console.log(`  Wk${String(gm.week).padStart(2)} ${gm.home ? "vs" : "@ "} ${gm.opponent.padEnd(18)} ${gm.played ? "" : "· "}${res}`);
  }
  console.log(`  next 3: ${s.next.map((g) => (g.home ? "vs " : "@ ") + g.opponent).join(", ")}`);
  console.log(`  last 4: ${s.last.map((g) => g.opponent + " " + g.result).join(", ") || "(none — season not started)"}`);
}

main().catch((e) => {
  console.error("schedule probe failed:", e);
  process.exit(1);
});
