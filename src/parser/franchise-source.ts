import Franchise from "madden-franchise";
import type { Row } from "./load-table.js";
import type { RecordProvider } from "./source.js";

// CFB 27 dynasty saves are Frostbite FBCHUNKS franchise files. madden-franchise
// bundles the game-year-27 college schema (data/schemas/27), so gameYearOverride
// 27 + gameTypeOverride "college" is fully self-contained. saveOnChange:false
// keeps it strictly read-only — the save is never written.
const CFB27_READONLY = {
  gameTypeOverride: "college",
  gameYearOverride: 27,
  saveOnChange: false,
} as const;

// The tables the v1 engine reads, by their stable uniqueId (see engine.ts).
const SEASON_UID = 3123991521;
const TEAM_UID = 3359508968;
const PLAYER_UID = 1612938518;

/** Open a raw CFB 27 dynasty save read-only and expose the tables the engine
 *  needs as a synchronous RecordProvider. The needed tables are read once up
 *  front (madden-franchise reads are async and per-table) and cached. */
export async function franchiseSaveProvider(savePath: string): Promise<RecordProvider> {
  const franchise = await Franchise.create(savePath, CFB27_READONLY);
  const cache = new Map<number, Row[]>();

  for (const uniqueId of [SEASON_UID, TEAM_UID, PLAYER_UID]) {
    cache.set(uniqueId, await readTableRows(franchise, uniqueId));
  }

  return { records: (uniqueId) => cache.get(uniqueId) ?? [] };
}

async function readTableRows(franchise: any, uniqueId: number): Promise<Row[]> {
  const table = franchise.getTableByUniqueId(uniqueId);
  if (!table) throw new Error(`No table with uniqueId ${uniqueId} in save`);
  await table.readRecords();

  const fields = firstRecordFieldNames(table);
  const rows: Row[] = [];
  for (const record of table.records ?? []) {
    if (record.isEmpty) continue;
    const row: Row = { _row: record.index, _isEmpty: false };
    for (const name of fields) {
      try {
        row[name] = record[name];
      } catch {
        // A field that fails to decode is left off the row rather than aborting
        // the whole table; the normalizers read only a known handful of fields.
      }
    }
    rows.push(row);
  }
  return rows;
}

function firstRecordFieldNames(table: any): string[] {
  for (const record of table.records ?? []) {
    if (!record || record.isEmpty) continue;
    const names = Object.keys(record.fields ?? {});
    if (names.length) return names;
  }
  return [];
}
