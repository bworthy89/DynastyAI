import { describe, it, expect } from "vitest";
import { buildSignals, topSignals, type BriefingInputs, type Signal } from "../../src/analytics/briefing-signals.js";
import { recruitKey, type PlayerSnap, type RecruitSnap, type Snapshot } from "../../src/analytics/snapshot.js";

const recruit = (over: Partial<RecruitSnap> & { name: string; position: string }): [string, RecruitSnap] => {
  const r: RecruitSnap = {
    stars: 4, you: 60, rivalName: "Auburn", rivalInf: 55, lead: true, priority: 65, nationalRank: 50, scholarship: "None", ...over,
  };
  return [recruitKey(r.name, r.position), r];
};

const snap = (recruits: [string, RecruitSnap][], players: [string, PlayerSnap][] = [], over: Partial<Snapshot> = {}): Snapshot => ({
  team: "Florida State", season: 2026, dynastyYear: 0, week: 5, stage: "RegularSeason", label: "Year 1 · Wk 5",
  recruits: Object.fromEntries(recruits), players: Object.fromEntries(players), budgetRemaining: 500, ...over,
});

const inputs = (over: Partial<BriefingInputs> = {}): BriefingInputs => ({
  groups: [{ group: "OL", status: "Adequate", windows: { plusTwo: "Good" }, graduating: 0, count: 9, bestReturner: 80, subscores: { backupQuality: 30 } }],
  blueprint: { remaining: 500, topLineKey: "facilities", lines: [{ key: "facilities", label: "Facilities", pct: 40, reason: "Best marginal gain." }], note: "" },
  stage: "RegularSeason", hoursAssigned: 0, ...over,
});

describe("buildSignals", () => {
  it("fires rival-took-lead only when a lead actually flips", () => {
    const prior = snap([
      recruit({ name: "Marcus Hill", position: "CB", lead: true, you: 66, rivalInf: 60 }),
      recruit({ name: "Steady Sam", position: "WR", lead: true, you: 70, rivalInf: 40 }),
    ], [], { week: 4 });
    const current = snap([
      recruit({ name: "Marcus Hill", position: "CB", lead: false, you: 60, rivalInf: 67, rivalName: "Georgia", priority: 72 }),
      recruit({ name: "Steady Sam", position: "WR", lead: true, you: 71, rivalInf: 40 }),
    ]);
    const signals = buildSignals(current, prior, inputs());
    expect(signals.some((s) => s.id === `rival-took-lead:${recruitKey("Marcus Hill", "CB")}`)).toBe(true);
    expect(signals.some((s) => s.kind === "rival-took-lead" && s.id.includes("steady sam"))).toBe(false);
    // Marcus is claimed by the change signal, so no duplicate trailing-battle for him
    expect(signals.some((s) => s.id === `trailing-battle:${recruitKey("Marcus Hill", "CB")}`)).toBe(false);
  });

  it("fires new-injury for a newly hurt starter and flags a thin backup", () => {
    const prior = snap([], [["p1", { name: "Brandon Smith", position: "LG", overall: 78, injured: false, seasonEnding: false }]], { week: 4 });
    const current = snap([], [["p1", { name: "Brandon Smith", position: "LG", overall: 78, injured: true, seasonEnding: true }]]);
    const signals = buildSignals(current, prior, inputs());
    const inj = signals.find((s) => s.id === "new-injury:p1");
    expect(inj).toBeDefined();
    expect(inj?.category).toBe("roster");
    expect(inj?.urgency).toBeGreaterThanOrEqual(86);
    expect(inj?.headline.toLowerCase()).toContain("no proven backup");
  });

  it("does not fire new-injury for a player who was already injured", () => {
    const prior = snap([], [["p1", { name: "Hurt Guy", position: "LG", overall: 78, injured: true, seasonEnding: false }]], { week: 4 });
    const current = snap([], [["p1", { name: "Hurt Guy", position: "LG", overall: 78, injured: true, seasonEnding: false }]]);
    expect(buildSignals(current, prior, inputs()).some((s) => s.kind === "new-injury")).toBe(false);
  });

  it("produces only state-based signals on the first open (no prior)", () => {
    const current = snap([recruit({ name: "Oscar Petty", position: "HB", lead: false, you: 59, rivalInf: 67, rivalName: "Auburn", priority: 70 })]);
    const signals = buildSignals(current, null, inputs({ groups: [
      { group: "RB", status: "Thin", windows: { plusTwo: "Critical" }, graduating: 3, count: 4, bestReturner: 68, subscores: { backupQuality: 30 } },
    ] }));
    expect(signals.some((s) => s.kind === "rival-took-lead")).toBe(false);
    expect(signals.some((s) => s.kind === "trailing-battle")).toBe(true);
    expect(signals.some((s) => s.kind === "roster-hole")).toBe(true);
    expect(signals.some((s) => s.kind === "program")).toBe(true);
  });

  it("caps trailing battles and ranks them by urgency (priority)", () => {
    const many = [40, 55, 62, 70, 66].map((p, i) =>
      recruit({ name: `Target ${i}`, position: "HB", lead: false, you: 50, rivalInf: 60, rivalName: "Auburn", priority: p }),
    );
    const battles = buildSignals(snap(many), null, inputs()).filter((s) => s.kind === "trailing-battle");
    expect(battles.length).toBeLessThanOrEqual(3);
    expect(battles[0].urgency).toBeGreaterThanOrEqual(battles[battles.length - 1].urgency);
    // the priority-40 target is below the floor and shouldn't appear
    expect(battles.some((s) => s.facts["priority"] === 40)).toBe(false);
  });
});

describe("topSignals", () => {
  it("caps a single category so the briefing stays varied", () => {
    const mk = (i: number, cat: Signal["category"], urg: number): Signal => ({
      id: `s${i}`, category: cat, kind: cat, urgency: urg, headline: "h", facts: {},
    });
    const pool = [mk(1, "urgent", 95), mk(2, "urgent", 90), mk(3, "urgent", 85), mk(4, "roster", 70), mk(5, "program", 40)];
    const picked = topSignals(pool, 5);
    expect(picked.filter((s) => s.category === "urgent").length).toBeLessThanOrEqual(2);
    expect(picked.map((s) => s.category)).toContain("roster");
  });
});
