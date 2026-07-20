import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { Row } from "../parser/load-table.js";

// Is records(UserRecruitTarget) order the same as the on-screen board order? The
// board's Recruits[] array is the display order (reordering rewrites it). Follow it
// via the raw API and print slot -> UserRecruitTarget row + name, to compare against
// records() row order.
//   npx tsx src/cli/inspect-boardorder.ts "<save path>"

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-boardorder <save>"); process.exit(1); }

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const raw = await Franchise.create(savePath, CFB27);
  const byId = new Map<number, number>(); // tableId -> table index
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const id = t.header?.tableId;
    if (Number.isInteger(id) && !byId.has(id)) byId.set(id, i);
  }
  async function readRow(tableId: number, rowIdx: number): Promise<Row | null> {
    const idx = byId.get(tableId);
    if (idx == null) return null;
    try {
      const t = raw.getTableByIndex(idx);
      await t.readRecords();
      const rec = t?.records?.[rowIdx];
      if (!rec || rec.isEmpty || !rec.fields) return null;
      const row: Row = { _row: rowIdx, _isEmpty: false };
      for (const k of Object.keys(rec.fields)) { try { row[k] = rec[k]; } catch { /* */ } }
      return row;
    } catch { return null; }
  }
  const nameOf = (target: Row | null): string => {
    if (!target) return "?";
    const rec = provider.refRecord(target["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    return player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
  };

  // records() row order
  const targets = provider.records(USER_TARGET_UID);
  const recordsOrder = targets.map((t) => nameOf(t));

  // board Recruits[] array order
  const teamRow = findUserTeamRow(provider.records(TEAM_UID));
  const board = provider.refRecord(teamRow["RecruitingBoard"]);
  const boardRef = board ? str(board["Recruits"]) : "";
  const d = isRef(boardRef) ? decodeRef(boardRef) : null;
  const arr = d ? await readRow(d.tableId, d.row) : null;
  const arrOrder: string[] = [];
  if (arr) {
    const slots = Object.keys(arr).filter((k) => /^RecruitTarget\d+$/.test(k)).sort((a, b) => Number(a.slice(13)) - Number(b.slice(13)));
    for (const slot of slots) {
      if (!isRef(arr[slot])) continue;
      const sd = decodeRef(str(arr[slot]))!;
      const el = await readRow(sd.tableId, sd.row);
      arrOrder.push(`${nameOf(el)}  (UserRecruitTarget row ${sd.row})`);
    }
  }

  console.log(`=== side by side (records order  |  board Recruits[] order) ===`);
  const n = Math.max(recordsOrder.length, arrOrder.length);
  for (let i = 0; i < n; i++) {
    console.log(`  ${String(i).padStart(2)}. ${(recordsOrder[i] ?? "").padEnd(24)} | ${arrOrder[i] ?? ""}`);
  }
  console.log(`\nSAME ORDER? ${recordsOrder.join("|") === arrOrder.map((s) => s.split("  (")[0]).join("|") ? "YES" : "NO"}`);
}

main().catch((e) => { console.error("board-order probe failed:", e); process.exit(1); });
