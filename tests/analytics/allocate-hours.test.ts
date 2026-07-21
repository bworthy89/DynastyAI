import { describe, it, expect } from "vitest";
import { allocateHours, pitchesAvailable } from "../../src/analytics/gm-plan.js";
import type { RecruitingBoard, RecruitView, RecruitAction } from "../../src/analytics/recruiting.js";

const ACTION_HOURS = new Set([5, 10, 20, 25, 40, 50]);

function rec(over: Partial<RecruitView> = {}): RecruitView {
  return {
    name: "R",
    position: "HB",
    stars: 4,
    overall: 80,
    homeState: "",
    pipeline: "",
    nationalRank: 0,
    positionRank: 0,
    priority: 50,
    winPct: 50,
    needStatus: "Adequate",
    recommendation: "",
    reason: "",
    factors: { talent: 0, need: 0, commit: 0, dev: 0 },
    influence: { you: 0, topRival: 0, topRivalName: "" },
    rank: 3,
    rankSize: 6,
    momentum: "flat",
    allocatedHours: 0,
    actions: [],
    hoursSpent: 0,
    scholarship: "None",
    favorite: false,
    nil: { expectation: 0, offer: 0, offerPct: 0, status: "none", floorRaised: false },
    suggestedNil: { amount: 0, pct: 0, tag: "none" },
    stage: "top10",
    stageLabel: "Top 10",
    flip: { locked: false, note: "" },
    ...over,
  } as RecruitView;
}

const board = (recruits: RecruitView[]): RecruitingBoard => ({ onBoard: recruits.length, hoursTotal: 400, hoursAssigned: 0, recruits });

describe("allocateHours — discrete recruiting actions", () => {
  it("recommends a NAMED action at a fixed hour cost, never a fractional number", () => {
    const a = allocateHours(board([rec({ name: "Top", priority: 90, winPct: 80, rank: 1, rankSize: 6 })])).allocations[0];
    expect(a.recommendLabel).not.toBe("");
    expect(ACTION_HOURS.has(a.recommendHours)).toBe(true);
  });

  it("reads the hours already committed and the active actions from the recruit", () => {
    const visit: RecruitAction = { key: "fb:Visit", label: "Visit", hours: 50 };
    const a = allocateHours(board([rec({ name: "Connor", allocatedHours: 50, actions: [visit] })])).allocations[0];
    expect(a.allocated).toBe(50);
    expect(a.activeActions).toContain("Visit 50h");
  });

  it("shows an off-cap visit without its bundled hour figure (the 50h isn't the real cost)", () => {
    const visit: RecruitAction = { key: "visit", label: "Visit", hours: 50, offCap: true };
    const a = allocateHours(board([rec({ name: "V", actions: [visit] })])).allocations[0];
    expect(a.activeActions).toContain("Visit · off-cap");
    expect(a.activeActions.join(" ")).not.toContain("50h"); // never claim a specific (wrong) visit cost
  });

  it("recommends no action for locked (signed / hard-commit) targets, with a note", () => {
    const a = allocateHours(board([rec({ name: "Signed", stage: "signed", flip: { locked: true, note: "signed" } })])).allocations[0];
    expect(a.locked).toBe(true);
    expect(a.recommendLabel).toBe("");
    expect(a.recommendNote).not.toBe("");
  });

  it("holds a comfortable leader who's already invested heavily", () => {
    const visit: RecruitAction = { key: "fb:Visit", label: "Visit", hours: 50 };
    const a = allocateHours(board([rec({ name: "Lead", rank: 1, rankSize: 6, allocatedHours: 50, actions: [visit] })])).allocations[0];
    expect(a.recommendLabel).toBe(""); // maintain, don't overspend
    expect(a.recommendNote.toLowerCase()).toContain("maintain");
  });

  it("recommends a heavier action for the higher-priority contested race", () => {
    // nextAction pours hours into contested races worth winning (not comfortable leads).
    const strong = rec({ name: "Strong", priority: 90, winPct: 45, rank: 2, rankSize: 6 });
    const weak = rec({ name: "Weak", priority: 30, winPct: 45, rank: 4, rankSize: 6 });
    const plan = allocateHours(board([strong, weak]));
    const s = plan.allocations.find((a) => a.name === "Strong")!;
    const w = plan.allocations.find((a) => a.name === "Weak")!;
    expect(s.recommendHours).toBeGreaterThan(w.recommendHours);
    expect(w.recommendLabel).not.toBe(""); // still gets a cheap action, not skipped
  });

  it("computes available as Total − Assigned; off-cap visits are NOT subtracted", () => {
    const visit: RecruitAction = { key: "visit", label: "Visit", hours: 10, offCap: true };
    const b: RecruitingBoard = { onBoard: 1, hoursTotal: 400, hoursAssigned: 350, recruits: [rec({ name: "V", actions: [visit] })] };
    const plan = allocateHours(b);
    expect(plan.stickyCommitted).toBe(350); // the game's own on-cap counter
    expect(plan.available).toBe(50); // 400 − 350; visits are future-dated/uncosted, not subtracted
  });

  it("never reports negative available (clamps at 0 when the board is maxed)", () => {
    const b: RecruitingBoard = { onBoard: 0, hoursTotal: 400, hoursAssigned: 420, recruits: [] };
    expect(allocateHours(b).available).toBe(0);
  });

  it("never recommends past the 50h per-prospect cap", () => {
    const ff: RecruitAction = { key: "ff", label: "Friends & Family", hours: 25 };
    const soft: RecruitAction = { key: "soft", label: "Soft Sell", hours: 20 };
    // 45h already committed → only 5h of room; a high-intensity target must still fit.
    const a = allocateHours(board([rec({ name: "Full", priority: 95, winPct: 20, stage: "top5", stageLabel: "Top 5", allocatedHours: 45, actions: [ff, soft] })])).allocations[0];
    expect(a.allocated + a.recommendHours).toBeLessThanOrEqual(50);
  });

  it("keeps a comfortable lead warm with a cheap nudge, not a heavy push", () => {
    // winPct ≥ 70 → nextAction holds the upgrade; the spread still gives a keep-warm floor.
    const lead = rec({ name: "Lead", priority: 80, winPct: 85, rank: 1, rankSize: 6 });
    const a = allocateHours(board([lead])).allocations[0];
    expect(a.recommendLabel).not.toBe(""); // covered, not skipped
    expect(a.recommendHours).toBeLessThanOrEqual(10); // a nudge, not Send the House
  });

  it("skips an action already active and steps up a tier", () => {
    const ff: RecruitAction = { key: "ff", label: "Friends & Family", hours: 25 };
    const a = allocateHours(board([rec({ name: "Mid", priority: 55, winPct: 55, rank: 3, rankSize: 6, allocatedHours: 25, actions: [ff] })])).allocations[0];
    expect(a.recommendLabel).not.toBe("Friends & Family"); // it's already active
  });

  it("carries rank, momentum, and the suggested NIL onto each row", () => {
    const a = allocateHours(board([rec({ name: "Deep", rank: 3, rankSize: 8, momentum: "up", suggestedNil: { amount: 500, pct: 100, tag: "ask" } })])).allocations[0];
    expect(a.rank).toBe(3);
    expect(a.trend).toBe("up");
    expect(a.nilAmount).toBe(500);
    expect(a.nilTag).toBe("ask");
  });

  it("never recommends a pitch (Soft/Hard Sell) before the recruit reaches Top 5", () => {
    // A strong recruit still at Top 10 → influence action only, and flagged locked.
    const a = allocateHours(board([rec({ name: "T10", priority: 70, winPct: 60, rank: 2, rankSize: 6, stage: "top10", stageLabel: "Top 10" })])).allocations[0];
    expect(["Soft Sell", "Hard Sell"]).not.toContain(a.recommendLabel);
    expect(a.pitchesLocked).toBe(true);
  });

  it("unlocks pitches once the recruit is in the Top 5", () => {
    const a = allocateHours(board([rec({ name: "T5", priority: 45, winPct: 40, rank: 3, rankSize: 6, stage: "top5", stageLabel: "Top 5" })])).allocations[0];
    expect(a.pitchesLocked).toBe(false);
    expect(a.recommendLabel).toBe("Soft Sell"); // mid intensity at Top 5 → a pitch is now on the menu
  });

  it("exposes the pitch-availability rule (Top 5 and narrower)", () => {
    expect(pitchesAvailable("top10")).toBe(false);
    expect(pitchesAvailable("top5")).toBe(true);
    expect(pitchesAvailable("top3")).toBe(true);
    expect(pitchesAvailable("verbal")).toBe(true);
  });

  it("totals committed hours and this week's recommended action hours", () => {
    const visit: RecruitAction = { key: "fb:Visit", label: "Visit", hours: 50 };
    const plan = allocateHours(board([rec({ name: "A", allocatedHours: 50, actions: [visit] }), rec({ name: "B", priority: 60, winPct: 60 })]));
    expect(plan.allocatedTotal).toBe(50);
    expect(plan.recommendTotal).toBe(plan.allocations.reduce((s, a) => s + a.recommendHours, 0));
  });
});
