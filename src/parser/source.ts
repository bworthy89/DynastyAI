import type { Row } from "./load-table.js";
import { buildTableIndex } from "./table-resolver.js";
import { loadRecords } from "./load-table.js";

/** A source of table records addressed by their stable franchise uniqueId.
 *  The engine runs off this interface, so it doesn't care whether the data
 *  came from an exported JSON folder or a live franchise save file. */
export interface RecordProvider {
  /** Non-empty records for the table with this uniqueId. */
  records(uniqueId: number): Row[];
}

/** Provider backed by a folder of exported JSON tables (the parser-tool output). */
export function jsonFolderProvider(folder: string): RecordProvider {
  const idx = buildTableIndex(folder);
  return { records: (uniqueId) => loadRecords(idx, uniqueId) };
}
