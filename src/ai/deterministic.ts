import type { GroupFacts } from "./facts.js";
import type { Status } from "../analytics/config.js";

const RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };

// "an 80"/"an 89" (eighty… reads with a leading vowel sound); "a 92"/"a 77" otherwise.
const article = (n: number) => (n >= 80 && n <= 89 ? "an" : "a");
const Article = (n: number) => (n >= 80 && n <= 89 ? "An" : "A");

/** Templated scouting prose assembled purely from computed facts. This is the
 *  always-available fallback when no LLM is configured or its output is rejected.
 *  It uses only numbers present in `facts`, so it always passes the guardrail. */
export function deterministicBriefing(f: GroupFacts): string {
  const declines = RANK[f.plusTwo] < RANK[f.now];
  const strongNow = RANK[f.now] >= RANK.Good;

  let opening: string;
  if (f.status === "Elite") opening = `${Article(f.topOverall)} ${f.topOverall}-led group and one of the roster's real strengths today`;
  else if (f.status === "Good") opening = `Solid at the top with ${article(f.topOverall)} ${f.topOverall} and ${f.count} on the roster`;
  else if (f.status === "Adequate") opening = `Serviceable for now — ${article(f.topOverall)} ${f.topOverall} fronts a ${f.count}-deep group`;
  else opening = `A pressing need — only ${f.count} scholarship bodies behind ${article(f.topOverall)} ${f.topOverall}`;

  let arc: string;
  if (declines) {
    arc = `but ${f.graduating} of ${f.count} depart within two years and the best projected returner is ${article(f.bestReturner)} ${f.bestReturner}`;
  } else if (strongNow) {
    arc = `and enough youth returns to keep it healthy through the next two cycles`;
  } else {
    arc = `and it holds roughly steady over the next two cycles`;
  }

  let prose = `${opening}, ${arc}.`;
  if (f.devTalentReturning >= 2 && !declines) {
    prose += ` ${f.devTalentReturning} returning underclassmen carry plus development traits.`;
  }
  return prose;
}
