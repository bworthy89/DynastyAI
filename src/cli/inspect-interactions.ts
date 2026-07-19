import Franchise from "madden-franchise";

// DEBUG cont'd: find the table that holds per-recruit ALLOCATED hours (user reports
// 50+ on multiple recruits; UserRecruitTarget reads ~0). Dump candidate recruiting
// tables: row counts, fields, and any field carrying hour-like numbers. "lets debug."
//   npx tsx src/cli/inspect-interactions.ts "<save path>"

const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-interactions <save>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));

const TARGETS = new Set([
  "ProspectInteraction", "RecruitingActionBonus", "RecruitingActionFeedbackEntry",
  "EnterRecruitingRequest", "RecruitTarget", "SchoolPipelineInfluence", "RecruitSummaryEntry",
  "ActiveRecruitingPitch", "ProspectTargetSchool",
]);
const HOURISH = new Set([5, 10, 15, 20, 25, 30, 40, 50]);

async function dump(t: any, label: string) {
  try { await t.readRecords(); } catch { /* */ }
  const recs = (t.records ?? []).filter((r: any) => r && !r.isEmpty && r.fields);
  const fields = recs.length ? Object.keys(recs[0].fields) : [];
  console.log(`\n=== ${label} (tableId ${t.header?.tableId}, ${recs.length} non-empty rows) ===`);
  console.log(`  fields: ${fields.join(", ")}`);
  // Flag numeric fields whose values look like recruiting-hour amounts.
  const hourFields = new Set<string>();
  for (const rec of recs.slice(0, 200)) {
    for (const f of fields) {
      let v: any;
      try { v = rec[f]; } catch { continue; }
      const n = Number(v);
      if (Number.isFinite(n) && (HOURISH.has(n) || (n >= 5 && n <= 500 && n % 5 === 0))) hourFields.add(f);
    }
  }
  console.log(`  hour-like fields: ${[...hourFields].join(", ") || "(none)"}`);
  for (const rec of recs.slice(0, 6)) {
    const picks = fields.map((f) => { try { return `${f}=${str(rec[f]).slice(0, 18)}`; } catch { return `${f}=?`; } });
    console.log(`  row ${rec.index}: ${picks.slice(0, 14).join("  ")}`);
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
    if (TARGETS.has(name) && !seen.has(name)) { seen.add(name); await dump(t, name); }
  }
}

main().catch((e) => { console.error("interactions probe failed:", e); process.exit(1); });
