import fs from "node:fs";
import type { TableIndex } from "./table-resolver.js";

export type Row = Record<string, unknown> & { _row: number; _isEmpty: boolean };

export function loadRecords(idx: TableIndex, uniqueId: number): Row[] {
  const loc = idx.byUniqueId(uniqueId);
  const data = JSON.parse(fs.readFileSync(loc.file, "utf8"));
  return (data.records as Row[]).filter((r) => r._isEmpty === false);
}
