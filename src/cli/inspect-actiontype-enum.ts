import Franchise from "madden-franchise";

// Definitive: dump the full RecruitingActionType enum value list from the save
// SCHEMA (not just the types observed in-use), so we can confirm whether a "DM"
// action exists and its EXACT string — instead of guessing "DMThePlayer".
//   npx tsx src/cli/inspect-actiontype-enum.ts "<save path>"

const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: inspect-actiontype-enum <save>"); process.exit(1); }

function dumpEnum(en: any): void {
  const members: any[] = en?.members ?? [];
  console.log(`\n=== enum ${en?.name} (${members.length} members) ===`);
  for (const m of members) {
    console.log(`  ${String(m?.name).padEnd(32)} value=${m?.value}  unformatted=${m?.unformattedValue ?? ""}`);
  }
}

async function main() {
  const franchise: any = await Franchise.create(savePath, CFB27);
  const schema: any = franchise.schema; // FranchiseSchema (evaluated)

  // 1) List every enum name so we can see what's actually available.
  const rawEnums = schema?.enums ?? schema?.enumMap ?? [];
  const enums: any[] = Array.isArray(rawEnums)
    ? rawEnums
    : (rawEnums && typeof rawEnums === "object" ? Object.values(rawEnums) : []);
  console.log(`enum container: ${Array.isArray(rawEnums) ? "array" : typeof rawEnums} -> ${enums.length} entries`);
  const recruitish = enums.filter((e: any) => /recruit|action|contact|sway|pitch|influence/i.test(String(e?.name)));
  console.log(`recruiting-related enums: ${recruitish.map((e: any) => e?.name).join(", ") || "(none)"}`);

  // 2) Dump the enums most likely to hold a "DM"/influence action, by name.
  const byName = (nm: string) => enums.find((e: any) => String(e?.name) === nm);
  for (const nm of ["RecruitingActionType", "RecruitingQuickActionType", "RecruitingPitchType", "RecruitingActionIntensity"]) {
    const en = byName(nm);
    if (en) dumpEnum(en); else console.log(`\n(no enum named ${nm})`);
  }

  // 3) Belt-and-suspenders: any enum whose MEMBERS mention dm/message/social/etc.
  console.log("\n=== enums with DM/message-like members ===");
  for (const e of enums) {
    const hit = (e?.members ?? []).find((m: any) => /dm|message|social|text|influenc/i.test(String(m?.name)));
    if (hit) console.log(`  ${e?.name}: ${hit?.name}`);
  }
}

main().catch((e) => { console.error("enum probe failed:", e); process.exit(1); });
