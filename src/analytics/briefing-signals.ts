import { GROUP_NAMES, POSITION_TO_GROUP, type GroupKey, type Status } from "./config.js";
import { recruitKey, type Snapshot } from "./snapshot.js";

// Turns the week-over-week snapshot diff plus current roster/blueprint state into
// a pool of candidate briefing signals, each with grounded facts, a deterministic
// coach-voice headline, and an urgency score. The LLM later curates the top few;
// the deterministic fallback simply takes the highest-urgency, category-varied set.

export type SignalCategory = "urgent" | "opportunity" | "roster" | "recruiting" | "program";

export interface Signal {
  id: string;
  category: SignalCategory;
  kind: string;
  urgency: number; // 0..100
  headline: string; // deterministic coach-voice text (fallback + LLM hint)
  facts: Record<string, string | number>;
}

export interface GroupInfo {
  group: GroupKey;
  status: Status;
  windows: { plusTwo: Status };
  graduating: number;
  count: number;
  bestReturner: number;
  subscores: { backupQuality: number };
}

export interface BlueprintInfo {
  remaining: number;
  topLineKey: string;
  lines: { key: string; label: string; pct: number; reason: string }[];
  note: string;
}

export interface BriefingInputs {
  groups: GroupInfo[];
  blueprint: BlueprintInfo;
  stage: string;
  hoursAssigned: number;
}

const STATUS_SEV: Record<Status, number> = { Critical: 4, Thin: 3, Adequate: 2, Good: 1, Elite: 0 };
const clampUrg = (n: number): number => Math.max(0, Math.min(100, Math.round(n)));
const starTxt = (n: number): string => (n > 0 ? `${n}★` : "");
const byUrg = (a: Signal, b: Signal): number => b.urgency - a.urgency;

/** Build the candidate signal pool. `prior` is null on the first-ever open of a
 *  dynasty (no history yet) — only state-based signals fire then. */
export function buildSignals(current: Snapshot, prior: Snapshot | null, inputs: BriefingInputs): Signal[] {
  const out: Signal[] = [];
  const claimed = new Set<string>(); // recruit keys already spoken for by a change signal

  const groupByKey = new Map<GroupKey, GroupInfo>(inputs.groups.map((g) => [g.group, g]));
  const preseason = /pre|off/i.test(inputs.stage);

  // --- Change-based: recruiting lead flips (need a prior week) --------------
  if (prior) {
    const flips: Signal[] = [];
    const gains: Signal[] = [];
    for (const [key, r] of Object.entries(current.recruits)) {
      const was = prior.recruits[key];
      if (!was) continue;
      if (was.lead && !r.lead) {
        claimed.add(key);
        flips.push({
          id: `rival-took-lead:${key}`,
          category: "urgent",
          kind: "rival-took-lead",
          urgency: clampUrg(82 + r.priority / 6),
          headline: `${r.rivalName || "A rival"} has taken the lead for ${starTxt(r.stars)} ${r.position} ${r.name} — you led last week and now trail ${r.you}–${r.rivalInf}.`,
          facts: { name: r.name, position: r.position, stars: r.stars, you: r.you, rival: r.rivalName, rivalInfluence: r.rivalInf, priority: r.priority },
        });
      } else if (!was.lead && r.lead) {
        claimed.add(key);
        gains.push({
          id: `you-took-lead:${key}`,
          category: "recruiting",
          kind: "you-took-lead",
          urgency: clampUrg(50 + r.priority / 8),
          headline: `You've overtaken ${was.rivalName || "the field"} for ${starTxt(r.stars)} ${r.position} ${r.name} — now ahead ${r.you}–${r.rivalInf}.`,
          facts: { name: r.name, position: r.position, stars: r.stars, you: r.you, rivalInfluence: r.rivalInf, priority: r.priority },
        });
      }
      const committed = /commit/i.test(r.scholarship) && !/commit/i.test(was.scholarship);
      if (committed) {
        claimed.add(key);
        out.push({
          id: `new-commit:${key}`,
          category: "recruiting",
          kind: "new-commit",
          urgency: 58,
          headline: `${starTxt(r.stars)} ${r.position} ${r.name} has committed — lock in the class and reallocate hours.`,
          facts: { name: r.name, position: r.position, stars: r.stars, priority: r.priority },
        });
      }
    }
    out.push(...flips.sort(byUrg).slice(0, 3), ...gains.sort(byUrg).slice(0, 2));

    // --- Change-based: new injuries -----------------------------------------
    const injuries: Signal[] = [];
    for (const [key, p] of Object.entries(current.players)) {
      const was = prior.players[key];
      if (!p.injured || (was && was.injured)) continue; // only newly injured
      const g = groupByKey.get(POSITION_TO_GROUP[p.position]);
      const thinBackup = g ? g.subscores.backupQuality < 40 : false;
      const starter = p.overall >= 72;
      const urg = (starter ? 86 : p.overall >= 62 ? 58 : 40) + (p.seasonEnding ? 6 : 0) + (starter && thinBackup ? 5 : 0);
      const backupTxt = starter && thinBackup ? " You have no proven backup behind him." : "";
      injuries.push({
        id: `new-injury:${key}`,
        category: "roster",
        kind: "new-injury",
        urgency: clampUrg(urg),
        headline: `${p.position} ${p.name} (${p.overall} OVR) is newly ${p.seasonEnding ? "out for the season" : "injured"}.${backupTxt}`,
        facts: { name: p.name, position: p.position, overall: p.overall },
      });
    }
    out.push(...injuries.sort(byUrg).slice(0, 3));
  }

  // --- State-based: recruiting battles you're losing right now --------------
  const battles: Signal[] = [];
  const opps: Signal[] = [];
  for (const [key, r] of Object.entries(current.recruits)) {
    if (claimed.has(key)) continue;
    if (r.priority < 45) continue;
    const margin = r.rivalInf - r.you;
    if (!r.lead && r.rivalName) {
      battles.push({
        id: `trailing-battle:${key}`,
        category: "urgent",
        kind: "trailing-battle",
        urgency: clampUrg(46 + r.priority * 0.4 + (margin <= 8 ? 8 : 0)),
        headline: `You trail ${r.rivalName} ${r.you}–${r.rivalInf} for ${starTxt(r.stars)} ${r.position} ${r.name}, one of your highest-value targets (priority ${r.priority}).`,
        facts: { name: r.name, position: r.position, stars: r.stars, you: r.you, rival: r.rivalName, rivalInfluence: r.rivalInf, priority: r.priority },
      });
    } else if (r.lead && margin >= -6 && r.rivalName) {
      // a valuable target you lead, but only just — a push locks it
      opps.push({
        id: `opportunity:${key}`,
        category: "opportunity",
        kind: "opportunity",
        urgency: clampUrg(44 + r.priority * 0.25),
        headline: `You lead ${r.rivalName} for ${starTxt(r.stars)} ${r.position} ${r.name} by only ${r.you - r.rivalInf} — a strong push locks a priority-${r.priority} target.`,
        facts: { name: r.name, position: r.position, stars: r.stars, you: r.you, rival: r.rivalName, rivalInfluence: r.rivalInf, priority: r.priority },
      });
    }
  }
  out.push(...battles.sort(byUrg).slice(0, 3), ...opps.sort(byUrg).slice(0, 2));

  // --- State-based: roster holes on the two-year horizon --------------------
  const holes: Signal[] = [];
  for (const g of inputs.groups) {
    const future = STATUS_SEV[g.windows.plusTwo];
    if (future < STATUS_SEV.Thin && g.graduating <= 0) continue;
    if (future < STATUS_SEV.Thin) continue; // only Thin/Critical futures
    const name = GROUP_NAMES[g.group];
    const departTxt = g.graduating > 0 ? `${g.graduating} of ${g.count} depart` : "little proven depth returns";
    holes.push({
      id: `roster-hole:${g.group}`,
      category: "roster",
      kind: "roster-hole",
      urgency: clampUrg((g.windows.plusTwo === "Critical" ? 60 : 46) + g.graduating * 2),
      headline: `${name} projects ${g.windows.plusTwo} within two years — ${departTxt}${g.bestReturner > 0 ? `, top returner ${g.bestReturner} OVR` : ""}. Make it a recruiting priority.`,
      facts: { group: name, graduating: g.graduating, count: g.count, bestReturner: g.bestReturner },
    });
  }
  out.push(...holes.sort(byUrg).slice(0, 3));

  // --- State-based: the program (Dynasty Points) call -----------------------
  if (inputs.blueprint.remaining > 0) {
    const top = inputs.blueprint.lines.find((l) => l.key === inputs.blueprint.topLineKey) ?? inputs.blueprint.lines[0];
    if (top) {
      out.push({
        id: "program:blueprint",
        category: "program",
        kind: "program",
        urgency: 38,
        headline: `With ${inputs.blueprint.remaining} Dynasty Points to spend, ${top.label} is your highest-value allocation (${top.pct}%). ${top.reason}`,
        facts: { remaining: inputs.blueprint.remaining, line: top.label, pct: top.pct },
      });
    }
  }

  // --- State-based: reallocate recruiting hours (in-season only) -------------
  if (!preseason && inputs.hoursAssigned > 0) {
    // handled implicitly by the War Room's per-recruit calls; a light nudge here
    const topBattle = battles.sort(byUrg)[0];
    if (topBattle) {
      out.push({
        id: "recruiting-alloc:hours",
        category: "recruiting",
        kind: "recruiting-alloc",
        urgency: 54,
        headline: `Shift recruiting hours toward ${topBattle.facts["name"]} — your board is spread across lower-value targets while a priority battle is close.`,
        facts: { name: topBattle.facts["name"] as string },
      });
    }
  }

  return out.sort(byUrg);
}

/** Deterministic fallback: the top `n` signals by urgency, capped so no single
 *  category floods the briefing (variety without the LLM). */
export function topSignals(signals: Signal[], n = 5): Signal[] {
  const perCategory: Partial<Record<SignalCategory, number>> = {};
  const picked: Signal[] = [];
  for (const s of [...signals].sort(byUrg)) {
    const used = perCategory[s.category] ?? 0;
    if (used >= 2 && picked.length >= 2) continue; // allow variety once the board is seeded
    perCategory[s.category] = used + 1;
    picked.push(s);
    if (picked.length >= n) break;
  }
  return picked;
}
