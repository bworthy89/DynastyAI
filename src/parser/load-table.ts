import fs from "node:fs";
import type { TableIndex } from "./table-resolver.js";

export type Row = Record<string, unknown> & { _row: number; _isEmpty: boolean };

export function loadRecords(idx: TableIndex, uniqueId: number): Row[] {
  // Absent table → empty, matching the live-save provider (franchiseSaveProvider),
  // so an optional table missing from an export degrades instead of throwing.
  const loc = idx.tryByUniqueId(uniqueId);
  if (!loc) return [];
  const data = JSON.parse(fs.readFileSync(loc.file, "utf8"));
  if (!Array.isArray(data.records)) {
    throw new Error(`Malformed table export (missing "records" array): ${loc.file}`);
  }
  return (data.records as Row[]).filter((r) => r._isEmpty === false);
}
