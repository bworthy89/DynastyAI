import Franchise from "madden-franchise";
import type { Row } from "./load-table.js";
import type { RecordProvider } from "./source.js";
import { decodeRef } from "./decode-ref.js";

// CFB 27 dynasty saves are Frostbite FBCHUNKS franchise files. madden-franchise
// bundles the game-year-27 college schema (data/schemas/27), so gameYearOverride
// 27 + gameTypeOverride "college" is fully self-contained. saveOnChange:false
// keeps it strictly read-only — the save is never written.
const CFB27_READONLY = {
  gameTypeOverride: "college",
  gameYearOverride: 27,
  saveOnChange: false,
} as const;

/** The minimal shape of an already-read madden-franchise table the provider needs. */
interface FranchiseTableLike {
  header: { uniqueId: number; tableId: number };
  records: unknown[];
}

/** Open a raw CFB 27 dynasty save read-only and expose its tables as a synchronous
 *  RecordProvider with reference resolution.
 *
 *  Every table is read up front (record *structure* only — field values decode
 *  lazily on first access, so this stays fast). That lets `refRecord` resolve a
 *  reference into ANY table, matching jsonFolderProvider, which already loads any
 *  table by tableId on demand. The old fixed allowlist could only resolve refs
 *  into ~19 preloaded tables, so a ref into any other table silently returned null
 *  on the raw path while working on the JSON path — a parity hazard now removed. */
export async function franchiseSaveProvider(savePath: string): Promise<RecordProvider> {
  const franchise = await Franchise.create(savePath, CFB27_READONLY);
  const tables = await readAllTables(franchise);
  return buildFranchiseProvider(tables);
}

/** Read every table's records (structure only; ~2s on a full save). madden-franchise
 *  logs a benign "Schema doesn't exist… generating generic schema" line for tables
 *  not in the bundled schema; that one message is filtered so it can't spam the app
 *  console. Any table that fails to read is skipped rather than aborting the load. */
export async function readAllTables(franchise: {
  tables?: FranchiseTableLike[];
}): Promise<FranchiseTableLike[]> {
  const out: FranchiseTableLike[] = [];
  // madden-franchise emits this via console.warn (not console.log) inside
  // readRecords for tables absent from the bundled schema; filter that one line so
  // it doesn't spam the app console, while letting every other warning through.
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].startsWith("Schema doesn't exist for this table")) return;
    origWarn(...args);
  };
  try {
    for (const table of franchise.tables ?? []) {
      try {
        await (table as unknown as { readRecords(): Promise<unknown> }).readRecords();
      } catch {
        continue;
      }
      out.push(table);
    }
  } finally {
    console.warn = origWarn;
  }
  return out;
}

/** Build a RecordProvider over already-read tables. Pure (no I/O), so it's unit
 *  testable without a save file. Rows are extracted (fields decoded) lazily per
 *  table on first access and cached, so only tables actually read pay the cost. */
export function buildFranchiseProvider(tables: FranchiseTableLike[]): RecordProvider {
  const tableByUniqueId = new Map<number, FranchiseTableLike>();
  const tableByTableId = new Map<number, FranchiseTableLike>();
  for (const t of tables) {
    // First-wins on a collision, matching jsonFolderProvider (tableIds and
    // uniqueIds are unique per table, so this is just defensive).
    if (!tableByUniqueId.has(t.header.uniqueId)) tableByUniqueId.set(t.header.uniqueId, t);
    if (!tableByTableId.has(t.header.tableId)) tableByTableId.set(t.header.tableId, t);
  }

  const extracted = new Map<number, { rows: Row[]; map: Map<number, Row> }>();
  function extractFor(table: FranchiseTableLike): { rows: Row[]; map: Map<number, Row> } {
    const tid = table.header.tableId;
    let e = extracted.get(tid);
    if (!e) {
      e = extractRows(table);
      extracted.set(tid, e);
    }
    return e;
  }

  return {
    records: (uniqueId) => {
      const t = tableByUniqueId.get(uniqueId);
      return t ? extractFor(t).rows : [];
    },
    refRecord: (ref) => {
      const d = decodeRef(typeof ref === "string" ? ref : "");
      if (!d) return null;
      const t = tableByTableId.get(d.tableId);
      return t ? extractFor(t).map.get(d.row) ?? null : null;
    },
  };
}

function extractRows(table: FranchiseTableLike): { rows: Row[]; map: Map<number, Row> } {
  const records = (table.records ?? []) as Array<Record<string, unknown> & { index: number; isEmpty: boolean; fields?: Record<string, unknown> }>;
  const fields = firstRecordFieldNames(records);
  const rows: Row[] = [];
  const map = new Map<number, Row>();
  for (const record of records) {
    if (record.isEmpty) continue;
    const row: Row = { _row: record.index, _isEmpty: false };
    for (const name of fields) {
      try {
        row[name] = record[name];
      } catch {
        // A field that fails to decode is left off the row rather than aborting
        // the table; consumers read only a known handful of fields.
      }
    }
    rows.push(row);
    map.set(record.index, row);
  }
  return { rows, map };
}

function firstRecordFieldNames(records: Array<{ isEmpty: boolean; fields?: Record<string, unknown> }>): string[] {
  for (const record of records) {
    if (!record || record.isEmpty) continue;
    const names = Object.keys(record.fields ?? {});
    if (names.length) return names;
  }
  return [];
}
