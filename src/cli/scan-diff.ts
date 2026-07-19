import Franchise from "madden-franchise";

// DEBUG: diff the user's board (UserRecruitTarget) between a BEFORE save and an
// AFTER save to reveal which field holds allocated hours. Match recruits by their
// stable Recruit ref. Also fully dumps RecruitingActionFeedbackEntry (HoursSpent).
//   npx tsx src/cli/scan-diff.ts "<before save>" "<after save>"

const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const USER_TARGET_UID = 3987156317; // UserRecruitTarget — stable uniqueId (never resolve by name)
const before = process.argv[2];
const after = process.argv[3];
if (!before || !after) { console.error("usage: scan-diff <before> <after>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));

/** Resolve a table by its stable uniqueId (the project rule) and read its rows. */
async function tableByUid(raw: any, uniqueId: number): Promise<any | null> {
  const t = raw.getTableByUniqueId(uniqueId);
  if (!t) return null;
  await t.readRecords();
  return t;
}

async function tableByName(raw: any, name: string): Promise<any | null> {
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    if (str(t.name) === name) { await t.readRecords(); return t; }
  }
  return null;
}

/** Map Recruit-ref → {field: value} for a UserRecruitTarget table. */
function boardMap(t: any): Map<string, Record<string, string>> {
  const m = new Map<string, Record<string, string>>();
  for (const rec of t.records ?? []) {
    if (!rec || rec.isEmpty || !rec.fields) continue;
    const key = str(rec["Recruit"]);
    const row: Record<string, string> = {};
    for (const f of Object.keys(rec.fields)) { try { row[f] = str(rec[f]); } catch { row[f] = "?"; } }
    m.set(key, row);
  }
  return m;
}

async function main() {
  const rawB = await Franchise.create(before, CFB27);
  const rawA = await Franchise.create(after, CFB27);

  const bT = await tableByUid(rawB, USER_TARGET_UID);
  const aT = await tableByUid(rawA, USER_TARGET_UID);
  console.log(`BEFORE rows=${bT?.records?.filter((r: any) => r && !r.isEmpty).length}  AFTER rows=${aT?.records?.filter((r: any) => r && !r.isEmpty).length}`);
  const bMap = boardMap(bT);
  const aMap = boardMap(aT);

  console.log(`\n=== UserRecruitTarget field changes (matched by Recruit ref) ===`);
  let matched = 0;
  for (const [key, aRow] of aMap) {
    const bRow = bMap.get(key);
    if (!bRow) continue;
    matched++;
    const changes: string[] = [];
    for (const f of Object.keys(aRow)) {
      if (f === "Recruit") continue;
      if (bRow[f] !== aRow[f]) changes.push(`${f}: ${bRow[f].slice(0, 14)} -> ${aRow[f].slice(0, 14)}`);
    }
    if (changes.length) console.log(`  recruit@${key.slice(-8)}: ${changes.join("  |  ")}`);
  }
  console.log(`  (matched ${matched} recruits across the two saves)`);

  // Full dump of the HoursSpent feedback table in the AFTER save.
  const fb = await tableByName(rawA, "RecruitingActionFeedbackEntry");
  if (fb) {
    console.log(`\n=== RecruitingActionFeedbackEntry (AFTER) — all rows ===`);
    for (const rec of (fb.records ?? [])) {
      if (!rec || rec.isEmpty || !rec.fields) continue;
      const fields = Object.keys(rec.fields);
      console.log(`  row ${rec.index}: ${fields.map((f) => { try { return `${f}=${str(rec[f]).slice(0, 16)}`; } catch { return `${f}=?`; } }).join("  ")}`);
    }
  }
}

main().catch((e) => { console.error("diff failed:", e); process.exit(1); });
