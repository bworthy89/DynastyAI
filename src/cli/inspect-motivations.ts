import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { findUserTeamRow } from "../domain/normalize-team.js";
import type { Row } from "../parser/load-table.js";

// Build step 1 probe: confirm the recruiting SELLING inputs are readable.
//   (a) recruit motivations + dealbreaker (Player.Motivation1/2/3, RecruitingDealbreaker, IdealRecruitingPitch)
//   (b) where the My School per-category grades live (scan Team fields).
//   npx tsx src/cli/inspect-motivations.ts "<save path>"

const RECRUIT_UID = 1873209313;
const USER_TARGET_UID = 3987156317;
const TEAM_UID = 3359508968;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-motivations <save>"); process.exit(1); }

const str = (v: unknown): string => (v == null ? "" : String(v));
const empty = (v: string): boolean => !v || v === "0000" || v === "Invalid" || /^0{32}$/.test(v);
const motivPop = (p: Row): boolean =>
  !empty(str(p["Motivation1"])) || !empty(str(p["Motivation2"])) || !empty(str(p["Motivation3"]));

function playerOf(provider: Awaited<ReturnType<typeof franchiseSaveProvider>>, rec: Row | null): Row | null {
  return rec ? provider.refRecord(rec["Player"]) : null;
}
function dump(label: string, p: Row): void {
  const name = `${str(p["FirstName"])} ${str(p["LastName"])}`.trim() || "?";
  const m = [str(p["Motivation1"]), str(p["Motivation2"]), str(p["Motivation3"])];
  console.log(`  ${label}${name.padEnd(22)} ${str(p["Position"]).padEnd(3)} motiv=[${m.join(", ")}] dealbreaker=${str(p["RecruitingDealbreaker"])} ideal=${str(p["IdealRecruitingPitch"])}`);
}

async function main() {
  const provider = await franchiseSaveProvider(savePath);

  // (a) How many POOL recruits have the 3 green-check motivations populated (scouting-gated)?
  const recruits = provider.records(RECRUIT_UID);
  let motivCount = 0;
  for (const rec of recruits) {
    const p = playerOf(provider, rec);
    if (p && motivPop(p)) motivCount++;
  }
  console.log(`=== pool (${recruits.length}): ${motivCount} recruits have populated Motivation1/2/3 (scouting-gated) ===`);

  // (b) The USER'S BOARD — these are the scouted/active ones; check if THEIR motivations filled in.
  let board: Row[] = [];
  try { board = provider.records(USER_TARGET_UID); } catch { /* */ }
  console.log(`\n=== user board (${board.length} targets) — do scouted recruits show motivations? ===`);
  for (const t of board) {
    const p = playerOf(provider, provider.refRecord(t["Recruit"]));
    if (!p) continue;
    const sch = str(t["ScholarshipStatus"]).padEnd(9);
    dump(`[${sch}] `, p);
  }
  if (board.length === 0) console.log("  (board empty — not an in-season scouted snapshot)");

  // (b) My School grades — scan the user's Team row for grade-like fields.
  const team = findUserTeamRow(provider.records(TEAM_UID));
  const re = /grade|prestige|exposure|tradition|contender|atmosphere|proximity|brand|myschool|playstyle|playingstyle/i;
  console.log(`\n=== Team fields matching grade/grade-source pattern ===`);
  for (const k of Object.keys(team)) {
    if (k.startsWith("_")) continue;
    if (re.test(k)) console.log(`  ${k.padEnd(34)} = ${str(team[k])}`);
  }
}

main().catch((e) => { console.error("motivations probe failed:", e); process.exit(1); });
