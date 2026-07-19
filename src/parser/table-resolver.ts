import fs from "node:fs";
import path from "node:path";

export interface TableLocation { file: string; tableId: number; uniqueId: number; name: string; }
export interface TableIndex {
  /** Location for this uniqueId, or throws if the table isn't in the export. */
  byUniqueId(uniqueId: number): TableLocation;
  /** Location for this uniqueId, or undefined if the table isn't present (optional/absent table). */
  tryByUniqueId(uniqueId: number): TableLocation | undefined;
  all(): TableLocation[];
}

function readHeaderSlice(file: string): string {
  const fd = fs.openSync(file, "r");
  try { const buf = Buffer.alloc(4096); const n = fs.readSync(fd, buf, 0, 4096, 0); return buf.toString("utf8", 0, n); }
  finally { fs.closeSync(fd); }
}

export function buildTableIndex(dir: string): TableIndex {
  const map = new Map<number, TableLocation>();
  const all: TableLocation[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!/^\d+_.*\.json$/.test(name)) continue;
    const file = path.join(dir, name);
    const s = readHeaderSlice(file);
    const uid = Number((s.match(/"uniqueId":\s*(\d+)/) || [])[1]);
    const tid = Number((s.match(/"tableId":\s*(\d+)/) || [])[1]);
    if (!uid) continue; // uniqueId 0 = placeholder, not addressable
    const loc: TableLocation = { file, tableId: tid, uniqueId: uid, name };
    all.push(loc);
    if (!map.has(uid)) map.set(uid, loc);
  }
  return {
    byUniqueId(uniqueId) {
      const loc = map.get(uniqueId);
      if (!loc) throw new Error(`No table with uniqueId ${uniqueId} in ${dir}`);
      return loc;
    },
    tryByUniqueId: (uniqueId) => map.get(uniqueId),
    all: () => all,
  };
}
