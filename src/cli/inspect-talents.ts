import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import { decodeRef } from "../parser/decode-ref.js";
import type { Row } from "../parser/load-table.js";

// Deep-probe the user coach's talent-tree data to answer ONE question before we
// hardcode a catalog: are the tree/node NAMES (or a definition table) recoverable
// from the save, or is only the unlock STATE present? "lets not guess."
//   npx tsx src/cli/inspect-talents.ts "<save path>"

const TEAM_UID = 3359508968;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-talents <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const isRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);
const keysOf = (row: Row): string[] => Object.keys(row).filter((k) => !k.startsWith("_"));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const raw = await Franchise.create(savePath, CFB27);

  // tableId -> {index,name} map, PocketScout-style, for decoding arbitrary refs.
  const byId = new Map<number, { index: number; name: string }>();
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const id = t.header?.tableId;
    if (Number.isInteger(id) && !byId.has(id)) byId.set(id, { index: i, name: str(t.name) });
  }

  // 1) Every table whose NAME hints at talent-tree DEFINITIONS (not just status).
  console.log("=== tables matching /talent|tree|subtree|archetype|skill|ability/i ===");
  for (const [id, info] of byId) {
    if (/talent|tree|subtree|archetype|skill|abilit/i.test(info.name)) {
      console.log(`  tableId ${id}  idx ${info.index}  ${info.name}`);
    }
  }

  // 2) The user coach -> ActiveTalentTree -> list -> each slot, full field dump.
  const teamRow = findUserTeamRow(provider.records(TEAM_UID));
  const coach = provider.refRecord(teamRow["HeadCoach"]);
  if (!coach) { console.log("no coach"); return; }
  console.log(`\nuser coach: ${str(coach["Name"])}  archetype=${str(coach["DominantArchetype"])}  specialty=${str(coach["COACH_SPECIALTY"])}  points=${str(coach["CoachPoints"])}`);

  const active = provider.refRecord(coach["ActiveTalentTree"]);
  if (!active) { console.log("no ActiveTalentTree"); return; }
  console.log(`\n=== ActiveTalentTree row — ALL fields ===`);
  for (const k of keysOf(active)) console.log(`  ${k.padEnd(30)} = ${str(active[k]).slice(0, 70)}${isRef(active[k]) ? "  (ref)" : ""}`);

  const list = provider.refRecord(active["TalentSubTreeStatusList"]);
  if (!list) { console.log("no TalentSubTreeStatusList"); return; }

  console.log(`\n=== sub-tree slots (full non-TalentStatus fields + node-state histogram + any ref targets) ===`);
  for (const slotKey of keysOf(list)) {
    if (!/^TalentSubTreeStatus\d+$/.test(slotKey)) continue;
    const ref = list[slotKey];
    if (!isRef(ref)) continue;
    const d = decodeRef(str(ref));
    const rec = provider.refRecord(ref);
    const rawTarget = d ? await readRaw(raw, byId, d.tableId, d.row) : null;
    const row = rec ?? rawTarget;
    if (!row) { console.log(`  ${slotKey}: -> table ${d?.tableId} row ${d?.row} (unresolved)`); continue; }

    const allKeys = keysOf(row);
    const talentKeys = allKeys.filter((k) => /^TalentStatus\d+$/.test(k));
    const otherKeys = allKeys.filter((k) => !/^TalentStatus\d+$/.test(k));
    const hist: Record<string, number> = {};
    for (const k of talentKeys) { const v = str(row[k]); if (v) hist[v] = (hist[v] ?? 0) + 1; }
    const targetName = d ? byId.get(d.tableId)?.name : "?";

    console.log(`\n  ${slotKey} -> ${targetName} (tableId ${d?.tableId} row ${d?.row})  nodes=${talentKeys.length}  states=${JSON.stringify(hist)}`);
    for (const k of otherKeys) {
      const v = row[k];
      let extra = "";
      if (isRef(v)) {
        const dd = decodeRef(str(v));
        const nm = dd ? byId.get(dd.tableId)?.name : undefined;
        const tgt = dd ? await readRaw(raw, byId, dd.tableId, dd.row) : null;
        extra = `  (ref -> ${nm ?? "?"} row ${dd?.row})` + (tgt ? ` :: ${namey(tgt)}` : "");
      }
      console.log(`      ${k.padEnd(26)} = ${str(v).slice(0, 60)}${extra}`);
    }
  }
}

// Read a row from an arbitrary table (by tableId) using the raw franchise, dumping
// all readable fields — for exploring definition tables the provider didn't preload.
async function readRaw(raw: any, byId: Map<number, { index: number; name: string }>, tableId: number, rowIdx: number): Promise<Row | null> {
  const info = byId.get(tableId);
  if (!info) return null;
  try {
    const t = raw.getTableByIndex(info.index);
    // readRecords is async and must run before t.records is populated, otherwise
    // every lookup resolves to "(unresolved)" against an empty records array.
    await t.readRecords();
    const rec = t?.records?.[rowIdx];
    if (!rec || rec.isEmpty || !rec.fields) return null;
    const row: Row = { _row: rowIdx, _isEmpty: false };
    for (const name of Object.keys(rec.fields)) { try { row[name] = rec[name]; } catch { /* skip */ } }
    return row;
  } catch { return null; }
}

// Pull any name-ish field out of a row so a definition table reveals itself.
function namey(row: Row): string {
  for (const k of ["Name", "DisplayName", "Title", "TalentName", "Description", "AssetName"]) {
    if (row[k] != null && str(row[k]).trim() !== "") return `${k}="${str(row[k]).slice(0, 40)}"`;
  }
  return keysOf(row).slice(0, 6).join(",");
}

main().catch((e) => { console.error("talent probe failed:", e); process.exit(1); });
