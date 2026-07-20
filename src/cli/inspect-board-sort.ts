import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";

// Find what encodes the in-game board ORDER. Dump (a) EVERY field of a board target +
// the Recruit + the RecruitingBoard (refs decoded) to catch any order/sort/index field,
// and (b) a table of every recruit with all plausible sort keys, so we can compare
// against the user's actual on-screen board order.
//   npx tsx src/cli/inspect-board-sort.ts "<save path>"

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);
const keysOf = (r: Row): string[] => Object.keys(r).filter((k) => !k.startsWith("_"));

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-board-sort <save>"); process.exit(1); }

function recAndPlayer(provider: RecordProvider, target: Row): { rec: Row | null; player: Row | null; name: string } {
  const rec = provider.refRecord(target["Recruit"]);
  const player = rec ? provider.refRecord(rec["Player"]) : null;
  const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
  return { rec, player, name };
}

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const raw = await Franchise.create(savePath, CFB27);
  const byId = new Map<number, { index: number; name: string }>();
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const id = t.header?.tableId;
    if (Number.isInteger(id) && !byId.has(id)) byId.set(id, { index: i, name: str(t.name) });
  }
  const dumpAll = (label: string, row: Row | null): void => {
    console.log(`\n=== ALL fields — ${label} ===`);
    if (!row) { console.log("  (none)"); return; }
    for (const k of keysOf(row)) {
      const v = row[k];
      if (isRef(v)) {
        const d = decodeRef(str(v));
        console.log(`  ${k.padEnd(30)} -> ${d ? byId.get(d.tableId)?.name ?? "?" : "?"} (row ${d?.row})`);
      } else {
        console.log(`  ${k.padEnd(30)} = ${str(v).slice(0, 44)}`);
      }
    }
  };

  const targets = provider.records(USER_TARGET_UID);
  const teamRow = findUserTeamRow(provider.records(TEAM_UID));
  const board = provider.refRecord(teamRow["RecruitingBoard"]);

  // (a) Complete field dumps to catch any order/sort/index field.
  dumpAll("RecruitingBoard", board ?? null);
  dumpAll("UserRecruitTarget[0]", targets[0] ?? null);
  dumpAll("Recruit[of target 0]", targets[0] ? recAndPlayer(provider, targets[0]).rec : null);

  // (b) Every recruit with all plausible sort keys, in records() order.
  console.log(`\n=== recruits with candidate sort keys (records order) ===`);
  console.log(`  ${"#".padStart(2)} ${"NAME".padEnd(20)} POS  natl  pos  state  commit  prodG  star  ovr  fav  scholarship  infl  cmtWk  stage`);
  targets.forEach((t, i) => {
    const { rec, player, name } = recAndPlayer(provider, t);
    const line = [
      String(i).padStart(2),
      name.padEnd(20),
      str(player?.["Position"]).padEnd(4),
      String(num(rec?.["NationalRank"])).padStart(4),
      String(num(rec?.["PositionRank"])).padStart(4),
      String(num(rec?.["StateRank"])).padStart(5),
      String(num(rec?.["CommitScore"])).padStart(6),
      str(rec?.["ProductionGrade"]).padStart(5),
      str(player?.["ProspectStarRating"]).slice(0, 4).padStart(4),
      String(num(player?.["OverallRating"])).padStart(3),
      str(t["IsFavorite"]).padStart(5),
      str(t["ScholarshipStatus"]).padEnd(11),
      String(num(t["ProspectInfluenceTotal"])).padStart(4),
      String(num(t["CommittedWeekNumber"])).padStart(5),
      str(rec?.["RecruitStage"]),
    ].join(" ");
    console.log(`  ${line}`);
  });
}

main().catch((e) => { console.error("board-sort probe failed:", e); process.exit(1); });
