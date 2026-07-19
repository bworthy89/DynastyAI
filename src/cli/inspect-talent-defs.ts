import Franchise from "madden-franchise";

// Second probe: do the DEFINITION tables (Talent[], TalentTreeEval, CoachTalentEffects,
// ActiveTalentTree) name the trees / nodes? If names live in node order we can build a
// fully save-verified catalog. "lets not guess."
//   npx tsx src/cli/inspect-talent-defs.ts "<save path>"

const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-talent-defs <save>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));

const TARGET_NAMES = new Set([
  "Talent", "Talent[]", "TalentTreeEval", "CoachTalentEffects", "ActiveTalentTree",
  "TalentSubTree", "TalentSubTree[]", "PositionToAbilityTable", "TalentDataTeamRelativeAbilities[]",
]);

async function dump(t: any, label: string) {
  try { await t.readRecords(); } catch (e) { console.log(`  (readRecords failed: ${e})`); }
  const records = (t.records ?? []).filter((r: any) => r && !r.isEmpty && r.fields);
  const fieldNames = records.length ? Object.keys(records[0].fields) : [];
  console.log(`\n=== ${label}  (tableId ${t.header?.tableId}, ${records.length} non-empty rows) ===`);
  console.log(`  fields: ${fieldNames.join(", ")}`);
  const nameyFields = fieldNames.filter((f) => /name|title|desc|label|type|archetype|asset|string|text/i.test(f));
  const sample = records.slice(0, 8);
  for (let i = 0; i < sample.length; i++) {
    const rec = sample[i];
    const picks = (nameyFields.length ? nameyFields : fieldNames.slice(0, 6))
      .map((f) => { try { return `${f}=${str(rec[f]).slice(0, 34)}`; } catch { return `${f}=?`; } });
    console.log(`  row ${rec.index}: ${picks.join("  ")}`);
  }
}

async function main() {
  const raw = await Franchise.create(savePath, CFB27);
  const seen = new Set<string>();
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const name = str(t.name);
    if (TARGET_NAMES.has(name) && !seen.has(name)) { seen.add(name); await dump(t, name); }
  }
  console.log(`\nfound: ${[...seen].join(", ")}`);
}

main().catch((e) => { console.error("talent-defs probe failed:", e); process.exit(1); });
