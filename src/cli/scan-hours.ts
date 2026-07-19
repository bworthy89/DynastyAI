import Franchise from "madden-franchise";

// DECISIVE DEBUG: scan EVERY recruit row for any allocated hours / active action.
// If the whole save is zero, the user's in-game allocations aren't in this file.
//   npx tsx src/cli/scan-hours.ts "<save path>"

const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const USER_TARGET_UID = 3987156317; // UserRecruitTarget — stable uniqueId (never resolve by name)
const savePath = process.argv[2];
if (!savePath) { console.error("usage: scan-hours <save>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const truthy = (v: unknown): boolean => v === true || str(v).toLowerCase() === "true";
const activeRef = (v: unknown): boolean => /^[01]{32}$/.test(str(v)) && str(v) !== "0".repeat(32);

const ACTION_BOOLS = ["SendTheHouse", "ContactFriendsAndFamily", "ContactHighSchoolCoaches", "SearchSocialMedia"];

async function scan(t: any, label: string) {
  await t.readRecords();
  const recs = (t.records ?? []).filter((r: any) => r && !r.isEmpty && r.fields);
  let hoursSpentNonZero = 0, actionsActive = 0, pitchActive = 0, visitScheduled = 0, visitFlag = 0;
  const examples: string[] = [];
  for (const rec of recs) {
    let hit = "";
    const hs = num(rec["ProspectHoursSpentCurrent"]);
    if (hs > 0) { hoursSpentNonZero++; hit += ` hoursSpent=${hs}`; }
    for (const f of ACTION_BOOLS) { try { if (truthy(rec[f])) { actionsActive++; hit += ` ${f}`; } } catch { /* */ } }
    try { const sp = str(rec["SwayPitch"]); if (sp && sp !== "Invalid" && sp !== "Invalid_") { pitchActive++; hit += ` sway=${sp}`; } } catch { /* */ }
    try { if (activeRef(rec["ScheduledVisit"])) { visitScheduled++; hit += " visitSched"; } } catch { /* */ }
    try { if (truthy(rec["VisitRecruitsSchool"])) visitFlag++; } catch { /* */ }
    if (hit && examples.length < 15) examples.push(`  row ${rec.index}:${hit}`);
  }
  console.log(`\n=== ${label} (${recs.length} rows) ===`);
  console.log(`  ProspectHoursSpentCurrent>0: ${hoursSpentNonZero}`);
  console.log(`  action booleans active:      ${actionsActive}`);
  console.log(`  SwayPitch active:            ${pitchActive}`);
  console.log(`  ScheduledVisit set:          ${visitScheduled}`);
  console.log(`  VisitRecruitsSchool=true:    ${visitFlag}`);
  if (examples.length) console.log(`  examples:\n${examples.join("\n")}`);
}

async function main() {
  const raw = await Franchise.create(savePath, CFB27);

  // UserRecruitTarget by its stable uniqueId — never by name (names/tableIds shift).
  const userTable = raw.getTableByUniqueId(USER_TARGET_UID);
  if (userTable) await scan(userTable, "UserRecruitTarget");

  // RecruitTarget's uniqueId isn't known in this repo, so it stays discovered by name.
  const want = new Set(["RecruitTarget"]);
  const seen = new Set<string>();
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const name = str(t.name);
    if (want.has(name) && !seen.has(name)) { seen.add(name); await scan(t, name); }
  }
}

main().catch((e) => { console.error("scan failed:", e); process.exit(1); });
