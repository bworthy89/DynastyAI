import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeam, findUserTeamRow } from "../domain/normalize-team.js";
import type { Row } from "../parser/load-table.js";

// Probe the recruiting RACE signals: for each board target, the user's rank among
// the prospect's interested schools and any week-over-week momentum fields — so a
// smarter hours allocator can weight by "where am I on the list / am I gaining or
// sliding" instead of guessing. "lets not guess."
//   npx tsx src/cli/inspect-recruit-race.ts "<save path>"

const TEAM_UID = 3359508968;
const RECRUIT_UID = 1873209313;
const USER_TARGET_UID = 3987156317;
const ARRAY_SLOTS = Array.from({ length: 10 }, (_, i) => `ProspectTargetSchool${i}`);
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-recruit-race <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const keysOf = (row: Row): string[] => Object.keys(row).filter((k) => !k.startsWith("_"));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const teamRows = provider.records(TEAM_UID);
  const userIdx = findUserTeam(teamRows).teamIndex;
  const nameByIndex = new Map<number, string>();
  for (const r of teamRows) nameByIndex.set(num(r["TeamIndex"]), str(r["DisplayName"] ?? r["LongName"]));

  const targets = provider.records(USER_TARGET_UID);
  if (targets.length === 0) { console.log("no board targets"); return; }

  // 1) Full field inventory on the target + a school record + the recruit.
  const t0 = targets[0];
  console.log("=== UserRecruitTarget — ALL fields ===");
  console.log("  " + keysOf(t0).join(", "));
  console.log("\n  rank/week/trend/influence-like fields:");
  for (const k of keysOf(t0).filter((k) => /rank|week|trend|momentum|delta|last|influence|interest|lean|position/i.test(k))) {
    console.log(`    ${k.padEnd(34)} = ${str(t0[k])}`);
  }
  const rec0 = provider.refRecord(t0["Recruit"]);
  if (rec0) {
    console.log("\n=== Recruit — rank/week/trend-like fields ===");
    for (const k of keysOf(rec0).filter((k) => /rank|week|trend|momentum|delta|last|lean|interest/i.test(k))) {
      console.log(`    ${k.padEnd(34)} = ${str(rec0[k])}`);
    }
    const arr0 = provider.refRecord(rec0["TopSchoolsList"]);
    if (arr0) {
      const s0 = provider.refRecord(arr0[ARRAY_SLOTS[0]]);
      if (s0) {
        console.log("\n=== ProspectTargetSchool (a school row) — ALL fields ===");
        console.log("  " + keysOf(s0).join(", "));
      }
    }
  }

  // 2) Per-target: user rank among schools + week-over-week influence delta.
  console.log("\n=== per-target race (rank of you among schools · influence now/last · delta) ===");
  for (const t of targets) {
    const rec = provider.refRecord(t["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
    const you = num(t["ProspectInfluenceTotal"]);
    const youLast = num(t["ProspectInfluenceTotalLastWeek"]);
    const delta = you - youLast;

    const infl: { name: string; inf: number; you: boolean }[] = [];
    const arr = rec ? provider.refRecord(rec["TopSchoolsList"]) : null;
    if (arr) {
      for (const slot of ARRAY_SLOTS) {
        const school = provider.refRecord(arr[slot]);
        if (!school) continue;
        const tid = num(school["TeamId"]);
        infl.push({ name: tid === userIdx ? "YOU" : nameByIndex.get(tid) ?? `#${tid}`, inf: num(school["TeamInfluence"]), you: tid === userIdx });
      }
    }
    infl.sort((a, b) => b.inf - a.inf);
    const rankFromList = infl.findIndex((s) => s.you) + 1; // 0 => not on list
    // Fallback rank from the board's own influence vs the listed rivals.
    const higher = infl.filter((s) => !s.you && s.inf > you).length;
    const rank = rankFromList > 0 ? rankFromList : higher + 1;
    const lead = infl[0]?.you ? "LEAD" : `${infl[0]?.name ?? "?"} leads`;
    const trend = delta > 0 ? `+${delta}▲` : delta < 0 ? `${delta}▼` : "0";
    console.log(
      `  ${name.padEnd(22)} rank ${rank}/${infl.length || "?"}  you=${String(you).padStart(3)} (last ${String(youLast).padStart(3)}, ${trend})  ${lead}  spent=${str(t["ProspectHoursSpentCurrent"])}`,
    );
  }
}

main().catch((e) => { console.error("race probe failed:", e); process.exit(1); });
