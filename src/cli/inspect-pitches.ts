import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { Row } from "../parser/load-table.js";

// DEBUG: the user has recruits with 50+ hours allocated, but ProspectHoursSpentCurrent
// and the action booleans read ~0. Follow the ActivePitches ref (per recruit) and hunt
// every table that could hold per-recruit allocated hours. "lets debug."
//   npx tsx src/cli/inspect-pitches.ts "<save path>"

const USER_TARGET_UID = 3987156317;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-pitches <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const isRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);
const keysOf = (row: Row): string[] => Object.keys(row).filter((k) => !k.startsWith("_"));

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

  // 1) Every table whose name hints at recruiting hours/pitches/activity.
  console.log("=== tables matching /pitch|recruit|hour|activit|allocat|action|sway|influence|contact/i ===");
  for (const [id, info] of byId) {
    if (/pitch|recruit|hour|activit|allocat|action|sway|influence|contact/i.test(info.name)) {
      console.log(`  tableId ${id}  idx ${info.index}  ${info.name}`);
    }
  }

  // 2) Follow ActivePitches for the first several targets; dump the full record.
  const targets = provider.records(USER_TARGET_UID);
  console.log("\n=== follow ActivePitches ref per target (full record dump) ===");
  for (const t of targets.slice(0, 6)) {
    const rec = provider.refRecord(t["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
    const apRaw = t["ActivePitches"];
    const d = isRef(apRaw) ? decodeRef(str(apRaw)) : null;
    if (!d) { console.log(`  ${name}: ActivePitches empty`); continue; }
    const tgt = await readRow(d.tableId, d.row);
    const tblName = byId.get(d.tableId)?.name ?? "?";
    console.log(`\n  ${name}  ActivePitches -> ${tblName} (tableId ${d.tableId} row ${d.row})`);
    if (tgt) {
      for (const k of keysOf(tgt.row)) {
        const v = tgt.row[k];
        const tag = isRef(v) ? `  (ref -> ${byId.get(decodeRef(str(v))?.tableId ?? -1)?.name ?? "?"})` : "";
        console.log(`      ${k.padEnd(26)} = ${str(v).slice(0, 46)}${tag}`);
      }
    }
  }
}

main().catch((e) => { console.error("pitches probe failed:", e); process.exit(1); });
