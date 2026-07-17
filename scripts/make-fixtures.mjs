import fs from "node:fs";
import path from "node:path";

const SRC = "C:/Users/bwort/OneDrive/Documents/EA SPORTS College Football 27/export/DYNASTY-JUL10-09h45m31-AUTOSAVE";
const OUT = "tests/fixtures/save-export";
fs.mkdirSync(OUT, { recursive: true });

const read = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8"));
const slimHeader = (h) => ({ name: h.name, tableId: h.tableId, uniqueId: h.uniqueId });

// SeasonInfo — copy whole (tiny)
fs.copyFileSync(path.join(SRC, "0045_SeasonInfo.json"), path.join(OUT, "0045_SeasonInfo.json"));

// Team — keep FSU + 2 others (to prove uniqueId disambiguation), all fields
const T = read("2220_Team.json");
const fsu = T.records.find((r) => r.DisplayName === "Florida State");
const others = T.records.filter((r) => !r._isEmpty && r.DisplayName && r.DisplayName !== "Florida State").slice(0, 2);
fs.writeFileSync(path.join(OUT, "2220_Team.json"),
  JSON.stringify({ meta: T.meta, header: slimHeader(T.header), fields: T.fields, records: [fsu, ...others] }, null, 1));

// Player — FSU roster only, keep every field (still small for 85 rows)
const P = read("0148_Player.json");
const roster = P.records.filter((r) => !r._isEmpty && r.TeamIndex === fsu.TeamIndex && r.OverallRating > 0);
fs.writeFileSync(path.join(OUT, "0148_Player.json"),
  JSON.stringify({ meta: P.meta, header: slimHeader(P.header), fields: P.fields, records: roster }, null, 1));

console.log(`Fixtures written: ${roster.length} FSU players, ${1 + others.length} teams.`);
