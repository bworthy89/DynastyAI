import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { Row } from "../parser/load-table.js";

// Confirm the linkage: UserRecruitTarget.RecruitingFeedback / ImmediateRecruitingFeedback
// -> RecruitingActionFeedbackEntry[] with HoursSpent + RecruitingActionType. Sum hours
// per recruit = the "allocated points" the user sees. "lets debug."
//   npx tsx src/cli/inspect-feedback.ts "<save path>"

const USER_TARGET_UID = 3987156317;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-feedback <save>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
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
  const cache = new Map<number, any>();
  async function readRow(tableId: number, rowIdx: number): Promise<{ name: string; row: Row } | null> {
    const info = byId.get(tableId);
    if (!info) return null;
    try {
      let t = cache.get(info.index);
      if (!t) { t = raw.getTableByIndex(info.index); await t.readRecords(); cache.set(info.index, t); }
      const rec = t?.records?.[rowIdx];
      if (!rec || rec.isEmpty || !rec.fields) return null;
      const row: Row = { _row: rowIdx, _isEmpty: false };
      for (const k of Object.keys(rec.fields)) { try { row[k] = rec[k]; } catch { /* */ } }
      return { name: str(t.name), row };
    } catch { return null; }
  }

  // Follow a ref that may be a single entry OR an array of entries; collect entries.
  async function entriesFrom(refVal: unknown): Promise<Row[]> {
    if (!isRef(refVal)) return [];
    const d = decodeRef(str(refVal));
    if (!d) return [];
    const target = await readRow(d.tableId, d.row);
    if (!target) return [];
    const tname = byId.get(d.tableId)?.name ?? "";
    if (tname.endsWith("[]")) {
      const out: Row[] = [];
      for (const k of keysOf(target.row)) {
        const dd = isRef(target.row[k]) ? decodeRef(str(target.row[k])) : null;
        if (!dd) continue;
        const el = await readRow(dd.tableId, dd.row);
        if (el) out.push(el.row);
      }
      return out;
    }
    return [target.row];
  }

  const targets = provider.records(USER_TARGET_UID);
  console.log("=== per-recruit allocated hours (via RecruitingFeedback entries) ===");
  for (const t of targets) {
    const rec = provider.refRecord(t["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
    const entries = [
      ...(await entriesFrom(t["RecruitingFeedback"])),
      ...(await entriesFrom(t["ImmediateRecruitingFeedback"])),
    ];
    const acts = entries
      .filter((e) => keysOf(e).includes("HoursSpent"))
      .map((e) => ({ type: str(e["RecruitingActionType"]), hrs: num(e["HoursSpent"]), inten: str(e["RecruitingActionIntensity"]) }));
    const totalHrs = acts.reduce((s, a) => s + a.hrs, 0);
    const actStr = acts.filter((a) => a.hrs > 0 || a.type !== "SCOUTING").map((a) => `${a.type}${a.inten && a.inten !== "Invalid_" ? `/${a.inten}` : ""}(${a.hrs}h)`).join(", ");
    console.log(`  ${name.padEnd(22)} allocated=${String(totalHrs).padStart(3)}h  [${actStr || "—"}]  (entries=${entries.length})`);
  }
}

main().catch((e) => { console.error("feedback probe failed:", e); process.exit(1); });
