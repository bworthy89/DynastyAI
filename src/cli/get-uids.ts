import Franchise from "madden-franchise";
import { franchiseSaveProvider } from "../parser/franchise-source.js";
import { decodeRef } from "../parser/decode-ref.js";

// Get stable uniqueIds + ref shape for the recruiting-feedback tables so the parser
// can preload them and resolve UserRecruitTarget.RecruitingFeedback -> action entries.
//   npx tsx src/cli/get-uids.ts "<save path>"

const USER_TARGET_UID = 3987156317;
const CFB27 = { gameTypeOverride: "college", gameYearOverride: 27, saveOnChange: false } as const;
const savePath = process.argv[2];
if (!savePath) { console.error("usage: get-uids <save>"); process.exit(1); }
const str = (v: unknown): string => (v == null ? "" : String(v));

async function main() {
  const provider = await franchiseSaveProvider(savePath);
  const raw = await Franchise.create(savePath, CFB27);

  const info = new Map<number, { uniqueId: number; index: number; name: string; isArray: boolean }>();
  for (let i = 0, miss = 0; i < 12000 && miss < 60; i++) {
    let t: any = null;
    try { t = raw.getTableByIndex(i); } catch { miss++; continue; }
    if (!t) { miss++; continue; }
    miss = 0;
    const id = t.header?.tableId;
    if (Number.isInteger(id) && !info.has(id)) info.set(id, { uniqueId: t.header?.uniqueId, index: i, name: str(t.name), isArray: Boolean(t.isArray) });
  }
  const show = (label: string, tableId?: number) => {
    if (tableId == null) { console.log(`  ${label}: (null)`); return; }
    const x = info.get(tableId);
    console.log(`  ${label}: ${x?.name}  uniqueId=${x?.uniqueId}  tableId=${tableId}  isArray=${x?.isArray}`);
  };

  // Named tables of interest.
  console.log("=== table uniqueIds ===");
  for (const [tid, x] of info) {
    if (/^(UserRecruitTarget|RecruitTarget|RecruitingActionFeedbackEntry)$/.test(x.name) || /RecruitingActionFeedbackEntry\[\]/.test(x.name) || /RecruitingFeedback/.test(x.name)) {
      console.log(`  ${x.name.padEnd(34)} uniqueId=${x.uniqueId}  tableId=${tid}  isArray=${x.isArray}`);
    }
  }

  // For a recruit with entries, follow the feedback refs to learn the shape.
  const targets = provider.records(USER_TARGET_UID);
  for (const t of targets) {
    const rec = provider.refRecord(t["Recruit"]);
    const player = rec ? provider.refRecord(rec["Player"]) : null;
    const name = player ? `${str(player["FirstName"])} ${str(player["LastName"])}`.trim() : "?";
    if (name !== "Connor Pierce" && name !== "Darren Tolbert") continue;
    console.log(`\n=== ${name} ===`);
    for (const f of ["RecruitingFeedback", "ImmediateRecruitingFeedback"]) {
      const d = decodeRef(str(t[f]));
      console.log(`  ${f} raw=${str(t[f]).slice(0, 20)}...`);
      show(`    -> target`, d?.tableId);
    }
  }
}

main().catch((e) => { console.error("get-uids failed:", e); process.exit(1); });
