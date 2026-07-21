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

// Tables the app reads, by stable uniqueId. Roster + program (engine/blueprint)
// and recruiting (war room). All are read once up front so the provider can serve
// records and resolve references synchronously (madden-franchise reads are async).
const PRELOAD_UNIQUE_IDS = [
  3123991521, // SeasonInfo
  3359508968, // Team
  1612938518, // Player
  1873209313, // Recruit
  3789266353, // ProspectTargetSchool  (TeamId, TeamInfluence)
  2332540366, // ProspectTargetSchool[] (top-schools array)
  220276943, // RecruitingBoard         (per-team hours budget)
  3987156317, // UserRecruitTarget       (the user's actual board targets)
  2412159097, // RecruitTarget[]          (the board's on-screen order → UserRecruitTarget refs)
  1860529246, // Coach                   (HC + coordinators for the AI GM plan)
  4049338978, // SeasonGame              (the schedule + results — Dynasty Hub)
  2377187865, // Stadium                 (venue names for matchup previews)
  1386036480, // ActiveTalentTree        (the user coach's talent tree — Coach Point advisor)
  1474184911, // TalentSubTreeStatus[]   (the coach's sub-tree list)
  1725084110, // TalentSubTreeStatus     (per-sub-tree node unlock state)
  3598605949, // RecruitingActionFeedbackEntry[] (per-recruit action list)
  2349105625, // RecruitingActionFeedbackEntry   (an action: HoursSpent + RecruitingActionType)
  3826510315, // ActiveRecruitingPitch[]         (per-recruit active pitches array)
  1559900276, // ActiveRecruitingPitch           (a pitch: Intensity SoftSell/HardSell/Sway)
];

/** Open a raw CFB 27 dynasty save read-only and expose the tables the app needs
 *  as a synchronous RecordProvider with reference resolution. */
export async function franchiseSaveProvider(savePath: string): Promise<RecordProvider> {
  const franchise = await Franchise.create(savePath, CFB27_READONLY);

  const byUniqueId = new Map<number, Row[]>();
  const rowByTableId = new Map<number, Map<number, Row>>();

  for (const uniqueId of PRELOAD_UNIQUE_IDS) {
    const table = franchise.getTableByUniqueId(uniqueId);
    if (!table) continue; // tolerate a schema/table that isn't present
    await table.readRecords();
    const tableId: number = table.header.tableId;
    const { rows, map } = extractRows(table);
    byUniqueId.set(uniqueId, rows);
    rowByTableId.set(tableId, map);
  }

  return {
    records: (uniqueId) => byUniqueId.get(uniqueId) ?? [],
    refRecord: (ref) => {
      const d = decodeRef(typeof ref === "string" ? ref : "");
      return d ? rowByTableId.get(d.tableId)?.get(d.row) ?? null : null;
    },
  };
}

function extractRows(table: any): { rows: Row[]; map: Map<number, Row> } {
  const fields = firstRecordFieldNames(table);
  const rows: Row[] = [];
  const map = new Map<number, Row>();
  for (const record of table.records ?? []) {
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

function firstRecordFieldNames(table: any): string[] {
  for (const record of table.records ?? []) {
    if (!record || record.isEmpty) continue;
    const names = Object.keys(record.fields ?? {});
    if (names.length) return names;
  }
  return [];
}
