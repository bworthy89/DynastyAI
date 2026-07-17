import { analyzeRoster } from "../analytics/engine.js";

const folder = process.argv[2] ?? "tests/fixtures/save-export";
const r = analyzeRoster(folder);
console.log(`\n${r.team} · ${r.season} · ${r.stage} · ${r.rosterSize} players\n`);
console.log("GROUP  SCORE  STATUS      CNT  TOP   NOW→NEXT→+2            RECOMMENDATION");
for (const g of r.groups) {
  const w = `${g.windows.now}/${g.windows.next}/${g.windows.plusTwo}`;
  console.log(
    `${g.group.padEnd(5)} ${String(g.score).padStart(4)}   ${g.status.padEnd(9)} ` +
    `${String(g.count).padStart(3)}  ${String(g.topOverall).padStart(3)}   ${w.padEnd(22)} ${g.recommendation}`,
  );
}
