import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { RecordProvider } from "../parser/source.js";
import type { Row } from "../parser/load-table.js";

// The board's Assigned counter and the game's used-hours don't match the app's
// action sum. Hunt the missing hours: per target, dump ScheduledVisit + the
// ActivePitches[] array + SwayPitch, and scan for any table/field with "hour" in it.
//   npx tsx src/cli/inspect-hours-hunt.ts "<save path>"

const TEAM_UID = 3359508968;
const USER_TARGET_UID = 3987156317;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);
const keysOf = (r: Row): string[] => Object.keys(r).filter((k) => !k.startsWith("_"));

const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-hours-hunt <save>"); process.exit(1); }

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
      for (const k of Object.keys(rec.fields)) { try { row[k] = rec[k]; } catch { /* */ } }
      return { name: str(t.name), row };
    } catch { return null; }
  }
  const follow = async (ref: unknown): Promise<{ name: string; row: Row } | null> => {
    if (!isRef(ref)) return null;
    const d = decodeRef(str(ref));
    return d ? readRow(d.tableId, d.row) : null;
  };

  const targets = provider.records(USER_TARGET_UID);
  const nameOf = (t: Row): string => {
    const rec = provider.refRecord(t["Recruit"]);
    const p = rec ? provider.refRecord(rec["Player"]) : null;
    return p ? `${str(p["FirstName"])} ${str(p["LastName"])}`.trim() : "?";
  };

  // Scheduled visit + active pitches per target.
  console.log("=== per-target visit + pitch state ===");
  for (const t of targets) {
    const sv = t["ScheduledVisit"];
    const svInfo = isRef(sv) ? (await follow(sv)) : null;
    const pitchesArr = await follow(t["ActivePitches"]);
    const pitchSlots = pitchesArr ? keysOf(pitchesArr.row).filter((k) => isRef(pitchesArr.row[k])) : [];
    const pitches: string[] = [];
    for (const slot of pitchSlots) {
      const el = await follow(pitchesArr!.row[slot]);
      if (el) pitches.push(`{${keysOf(el.row).map((k) => `${k}=${str(el.row[k]).slice(0, 10)}`).join(",")}}`);
    }
    if (svInfo || pitches.length || (str(t["SwayPitch"]) && str(t["SwayPitch"]) !== "Invalid")) {
      console.log(`  ${nameOf(t).padEnd(20)} ScheduledVisit=${svInfo ? `${svInfo.name}[${keysOf(svInfo.row).map((k) => `${k}=${str(svInfo.row[k]).slice(0, 8)}`).join(",")}]` : "none"}  SwayPitch=${str(t["SwayPitch"])}  ActivePitches=${pitches.join(" ") || "none"}`);
    }
  }

  // Any table with an hours field — dump the user-relevant row(s).
  console.log("\n=== tables whose name mentions recruit/hour ===");
  for (const [id, info] of byId) {
    if (!/recruit|hour|budget/i.test(info.name)) continue;
    console.log(`  tableId ${id}  ${info.name}`);
  }
}

main().catch((e) => { console.error("hours-hunt probe failed:", e); process.exit(1); });
