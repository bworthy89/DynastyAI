import type { GroupKey, Status } from "./config.js";

const RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };
interface Windows { now: Status; next: Status; plusTwo: Status; }
interface Facts { graduating: number; count: number; bestReturner: number; }

export function recommendForGroup(group: GroupKey, w: Windows, f: Facts): string {
  const worst = Math.min(RANK[w.now], RANK[w.next], RANK[w.plusTwo]);
  if (worst >= RANK.Good) return `${group} is healthy — no action needed near-term.`;
  const need = worst <= RANK.Critical ? 3 : worst <= RANK.Thin ? 2 : 1;
  const numWord = ["", "one", "two", "three"][need];
  return `Target ${numWord} ${group} — ${f.graduating} of ${f.count} depart within two years ` +
    `(best projected returner ${f.bestReturner}).`;
}
