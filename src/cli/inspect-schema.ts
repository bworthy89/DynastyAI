import Franchise from "madden-franchise";

// Schema discovery: list the tables in a real CFB27 save whose names relate to
// the schedule / games / stats, so we know what the Dynasty Hub feature can
// actually be built from before designing it. Reads headers only (fast).
//   npx tsx src/cli/inspect-schema.ts "<save path>"

const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;

const savePath = process.argv[2];
if (!savePath) {
  console.error('Usage: npx tsx src/cli/inspect-schema.ts "<save path>"');
  process.exit(1);
}

async function main() {
  const franchise = await Franchise.create(savePath, CFB27);
  const tables: Array<{ header?: { name: string; uniqueId: number; tableId: number; recordCapacity: number; isArray: boolean } }> =
    franchise.tables ?? [];
  console.log(`total tables in save: ${tables.length}\n`);

  const NOISE = /Reaction|Transaction|Event|Eval|Flow|Request|Director|Manager|Goals|Start|End|Update|Begin|Complete|Assign|Register|Suspension/i;
  const WANT = /sched|game|stat|standing|week|season|result|matchup|scor|streak|record|stadium|conference|rank|poll/i;
  const headers = tables.map((t) => t.header).filter((h): h is NonNullable<typeof h> => !!h);

  const hits = headers.filter((h) => WANT.test(h.name) && !NOISE.test(h.name)).sort((a, b) => b.recordCapacity - a.recordCapacity);
  console.log(`schedule/game/stats tables, noise filtered (${hits.length}), by capacity:`);
  for (const h of hits) {
    console.log(`  ${String(h.name).padEnd(34)} uid=${String(h.uniqueId).padEnd(12)} tid=${String(h.tableId).padEnd(6)} cap=${String(h.recordCapacity).padEnd(6)} array=${h.isArray}`);
  }

  // Optional: dump one table's fields + sample records + live row count.
  // Small numbers are treated as a tableId, large ones as a uniqueId.
  const dumpUid = Number(process.argv[3]);
  if (Number.isFinite(dumpUid) && dumpUid > 0) {
    const table = dumpUid < 100000 ? franchise.getTableById(dumpUid) : franchise.getTableByUniqueId(dumpUid);
    if (!table) {
      console.log(`\n(no table with uid ${dumpUid})`);
      return;
    }
    await table.readRecords();
    const recs = (table.records ?? []).filter((r: { isEmpty: boolean }) => !r.isEmpty);
    const fieldNames = recs.length ? Object.keys(recs[0].fields ?? {}) : [];
    console.log(`\n=== ${table.header.name} (uniqueId ${table.header.uniqueId}, tableId ${table.header.tableId}) — ${recs.length} live records ===`);
    console.log(`  fields: ${fieldNames.join(", ")}`);
    for (const r of recs.slice(0, 8)) {
      const vals = fieldNames.slice(0, 14).map((f) => `${f}=${String((r as Record<string, unknown>)[f])}`).join("  ");
      console.log(`   • ${vals}`);
    }
    return;
  }
}

main().catch((e) => {
  console.error("schema probe failed:", e);
  process.exit(1);
});
