import { franchiseSaveProvider } from "../parser/franchise-source.js";
import type { Row } from "../parser/load-table.js";

// Probe the real recruiting-ACTION fields per target: hours are spent on discrete
// actions (Social Media 5h, DM 10h, Friends&Family 25h, Send the House 50h, Soft
// Sell 20h, Hard Sell 40h), NOT a granular slider. Find which fields hold them and
// whether their hour-cost sum reconciles with RecruitingHoursAssigned. "lets not guess."
//   npx tsx src/cli/inspect-actions.ts "<save path>"

const USER_TARGET_UID = 3987156317;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-actions <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const keysOf = (row: Row): string[] => Object.keys(row).filter((k) => !k.startsWith("_"));

const ACTION_FIELDS = [
  "SearchSocialMedia",
  "ContactFriendsAndFamily",
  "ContactHighSchoolCoaches",
  "SendTheHouse",
  "SwayPitch",
  "ActivePitches",
  "ScheduledVisit",
  "VisitRecruitsSchool",
  "ProspectHoursSpentCurrent",
];

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const targets = provider.records(USER_TARGET_UID);
  if (targets.length === 0) { console.log("no board targets"); return; }

  // Distinct value sets per action field (to learn the type: bool / count / enum).
  console.log("=== distinct values per action field (all targets) ===");
  for (const f of ACTION_FIELDS) {
    const m = new Map<string, number>();
    for (const t of targets) { const v = str(t[f]); m.set(v, (m.get(v) ?? 0) + 1); }
    console.log(`  ${f.padEnd(28)} ${[...m.entries()].map(([v, n]) => `${v || "∅"}×${n}`).join("  ")}`);
  }

  // Per-target action values, for the recruits that clearly have activity.
  console.log("\n=== per-target action values ===");
  for (const t of targets) {
    const rec = provider.refRecord(t["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
    const parts = ACTION_FIELDS.map((f) => `${f.replace(/Contact|Search|Prospect/g, "")}=${str(t[f])}`);
    console.log(`  ${name.padEnd(22)} sch=${str(t["ScholarshipStatus"]).padEnd(9)} ${parts.join(" ")}`);
  }

  // Dump ALL fields of one active target so nothing is missed.
  const active = targets.find((t) => keysOf(t).some((k) => /pitch|sway|contact|sendthe|socialmedia/i.test(k) && str(t[k]) && str(t[k]) !== "0" && str(t[k]).toLowerCase() !== "false")) ?? targets[0];
  console.log("\n=== ALL fields of an active target ===");
  for (const k of keysOf(active)) if (!/^[01]{32}$/.test(str(active[k]))) console.log(`  ${k.padEnd(30)} = ${str(active[k])}`);
}

main().catch((e) => { console.error("actions probe failed:", e); process.exit(1); });
