import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { Row } from "../parser/load-table.js";

// Decisive probe: WHERE do the per-recruit assigned hours live? RecruitingBoard
// says 385 assigned but board targets' ProspectHoursSpentCurrent sums to ~10.
// Dump the board row's refs and follow Recruits -> RecruitTarget[] to find any
// per-recruit hours field. "lets not guess."
//   npx tsx src/cli/inspect-board.ts "<save path>"

const TEAM_UID = 3359508968;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-board <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const isRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);
const keysOf = (row: Row): string[] => Object.keys(row).filter((k) => !k.startsWith("_"));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const raw = await Franchise.create(savePath, CFB27);

  // tableId -> {index,name}
  const byId = new Map<number, { index: number; name: string }>();
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const id = t.header?.tableId;
    if (Number.isInteger(id) && !byId.has(id)) byId.set(id, { index: i, name: str(t.name) });
  }

  async function readRow(tableId: number, rowIdx: number): Promise<{ name: string; row: Row } | null> {
    const info = byId.get(tableId);
    if (!info) return null;
    try {
      const t = raw.getTableByIndex(info.index);
      await t.readRecords();
      const rec = t?.records?.[rowIdx];
      if (!rec || rec.isEmpty || !rec.fields) return null;
      const row: Row = { _row: rowIdx, _isEmpty: false };
      for (const k of Object.keys(rec.fields)) { try { row[k] = rec[k]; } catch { /* skip */ } }
      return { name: str(t.name), row };
    } catch { return null; }
  }

  const teamRow = findUserTeamRow(provider.records(TEAM_UID));
  const board = provider.refRecord(teamRow["RecruitingBoard"]);
  if (!board) { console.log("no board"); return; }

  console.log("=== RecruitingBoard row — ALL fields (+ decode refs) ===");
  for (const k of keysOf(board)) {
    const v = board[k];
    if (isRef(v)) {
      const d = decodeRef(str(v));
      const nm = d ? byId.get(d.tableId)?.name : "?";
      console.log(`  ${k.padEnd(30)} -> ${nm} (tableId ${d?.tableId} row ${d?.row})`);
    } else {
      console.log(`  ${k.padEnd(30)} = ${str(v).slice(0, 40)}`);
    }
  }

  // Follow every ref that points at an array/list, dump the first element's fields.
  console.log("\n=== following board refs into array/target tables ===");
  for (const k of keysOf(board)) {
    const v = board[k];
    if (!isRef(v)) continue;
    const d = decodeRef(str(v));
    if (!d) continue;
    const target = await readRow(d.tableId, d.row);
    if (!target) continue;
    const arrKeys = keysOf(target.row).filter((kk) => /^\w+?\d+$/.test(kk));
    console.log(`\n  ${k} -> ${target.name}  fields: ${keysOf(target.row).slice(0, 12).join(", ")}${keysOf(target.row).length > 12 ? " …" : ""}`);
    // If this is an array of refs, follow the first few slots and dump their fields.
    const slotRefs = keysOf(target.row).filter((kk) => isRef(target.row[kk]));
    for (const slot of slotRefs.slice(0, 3)) {
      const sd = decodeRef(str(target.row[slot]));
      if (!sd) continue;
      const el = await readRow(sd.tableId, sd.row);
      if (!el) continue;
      const hoursish = keysOf(el.row).filter((kk) => /hour|point|assign|spent|week|priorit|budget/i.test(kk));
      console.log(`     ${slot} -> ${el.name} row ${sd.row}  |hours-like: ${hoursish.map((kk) => `${kk}=${str(el.row[kk])}`).join("  ") || "(none)"}`);
      console.log(`        all fields: ${keysOf(el.row).join(", ")}`);
    }
  }
}

main().catch((e) => { console.error("board probe failed:", e); process.exit(1); });
