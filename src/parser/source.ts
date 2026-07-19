import fs from "node:fs";
import type { Row } from "./load-table.js";
import { buildTableIndex } from "./table-resolver.js";
import { loadRecords } from "./load-table.js";
import { decodeRef } from "./decode-ref.js";

/** A source of table records addressed by their stable franchise uniqueId, plus
 *  reference resolution. The engine runs off this interface, so it doesn't care
 *  whether the data came from an exported JSON folder or a live franchise save. */
export interface RecordProvider {
  /** Non-empty records for the table with this uniqueId. */
  records(uniqueId: number): Row[];
  /** Resolve a 32-bit binary reference string to the record it points at, or
   *  null (null ref, malformed, or target table/row not present). */
  refRecord(ref: unknown): Row | null;
}

/** Provider backed by a folder of exported JSON tables (the parser-tool output). */
export function jsonFolderProvider(folder: string): RecordProvider {
  const idx = buildTableIndex(folder);

  // tableId → file, for reference resolution (refs carry the 15-bit tableId).
  const fileByTableId = new Map<number, string>();
  for (const loc of idx.all()) if (!fileByTableId.has(loc.tableId)) fileByTableId.set(loc.tableId, loc.file);

  // Lazily-built row maps per table, so following many refs stays cheap.
  const rowMaps = new Map<number, Map<number, Row>>();
  function rowMap(tableId: number): Map<number, Row> {
    let m = rowMaps.get(tableId);
    if (!m) {
      m = new Map();
      const file = fileByTableId.get(tableId);
      if (file) {
        const data = JSON.parse(fs.readFileSync(file, "utf8"));
        const records = Array.isArray(data.records) ? (data.records as Row[]) : [];
        for (const r of records) if (r._isEmpty === false) m.set(r._row, r);
      }
      rowMaps.set(tableId, m);
    }
    return m;
  }

  return {
    records: (uniqueId) => loadRecords(idx, uniqueId),
    refRecord: (ref) => {
      const d = decodeRef(typeof ref === "string" ? ref : "");
      return d ? rowMap(d.tableId).get(d.row) ?? null : null;
    },
  };
}
