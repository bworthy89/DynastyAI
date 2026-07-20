import { describe, it, expect } from "vitest";
import { availableHours, boardActionBucket, boardHoursSplit, dealbreakerGrade, meetsDealbreaker, nextAction, type RecruitHoursCtx } from "../../src/analytics/recruiting-hours.js";
import { ACTIONS } from "../../src/analytics/recruiting-actions-config.js";

describe("availableHours (returned/sticky split)", () => {
  it("frees the pool minus the sticky commitments", () => {
    // hardSell(40) + F&F(25) are sticky; scout(10) + offer(5) are returned.
    const s = availableHours(400, ["hardSell", "friendsFamily", "scout", "offer"]);
    expect(s.stickyCommitted).toBe(65);
    expect(s.returnedFreed).toBe(15);
    expect(s.available).toBe(335);
  });

  it("returns the whole pool when nothing is committed", () => {
    expect(availableHours(400, []).available).toBe(400);
  });

  it("never goes negative when sticky exceeds the pool", () => {
    expect(availableHours(30, ["sendTheHouse"]).available).toBe(0);
  });
});

describe("boardHoursSplit (returned vs sticky across the board)", () => {
  it("classifies board actions into buckets via the config", () => {
    expect(boardActionBucket("house", "Send the House")).toBe("sticky");
    expect(boardActionBucket("ff", "Friends & Family")).toBe("sticky");
    expect(boardActionBucket("pitch", "Hard Pitch")).toBe("sticky");
    expect(boardActionBucket("scholarship", "Scholarship")).toBe("returned");
    expect(boardActionBucket("fb:VisitRecruitsSchool", "Visit")).toBe("returned");
  });

  it("frees the pool minus sticky commitments, summing observed hours", () => {
    const actions = [
      { key: "house", label: "Send the House", hours: 50 }, // sticky
      { key: "ff", label: "Friends & Family", hours: 25 }, // sticky
      { key: "scholarship", label: "Scholarship", hours: 5 }, // returned
      { key: "fb:VisitRecruitsSchool", label: "Visit", hours: 50 }, // returned
    ];
    const s = boardHoursSplit(400, actions);
    expect(s.stickyCommitted).toBe(75);
    expect(s.returnedFreed).toBe(55);
    expect(s.available).toBe(325); // 400 − 75 sticky
  });

  it("never goes negative when sticky exceeds the pool", () => {
    expect(boardHoursSplit(30, [{ key: "house", label: "Send the House", hours: 50 }]).available).toBe(0);
  });
});

describe("dealbreaker gate", () => {
  const team = { ProgramPointsConferencePrestigeGrade: "Bplus", ProgramPointsStadiumAtmosphereGrade: "Cminus" };

  it("reads the My School grade backing a mapped dealbreaker", () => {
    expect(dealbreakerGrade("ConferencePrestige", team)).toBe("Bplus");
  });

  it("is satisfied when the grade clears the minimum", () => {
    expect(meetsDealbreaker("ConferencePrestige", team)).toBe(true); // B+ >= C-
  });

  it("fails when the grade is below the minimum", () => {
    expect(meetsDealbreaker("ConferencePrestige", { ProgramPointsConferencePrestigeGrade: "F" })).toBe(false);
  });

  it("does not gate on categories with no mapped grade (per-recruit / unlocated)", () => {
    expect(dealbreakerGrade("ProximityToHome", team)).toBeNull();
    expect(meetsDealbreaker("ProximityToHome", team)).toBe(true);
  });

  it("treats an Invalid (absent) dealbreaker as satisfied", () => {
    expect(meetsDealbreaker("Invalid", team)).toBe(true);
  });
});

describe("nextAction", () => {
  const base: RecruitHoursCtx = {
    stage: "top5", priority: 70, winPct: 50, hasScholarship: true,
    canOffer: true, scouted: true, dealbreakerOk: true, dealbreakerStrong: true, active: [],
  };

  it("drops a dealbreaker-risk recruit (no spend)", () => {
    const r = nextAction({ ...base, dealbreakerOk: false });
    expect(r.action).toBeNull();
    expect(r.note).toMatch(/dealbreaker/i);
  });

  it("holds a locked (hard-commit / signed) recruit", () => {
    expect(nextAction({ ...base, stage: "hard" }).action).toBeNull();
    expect(nextAction({ ...base, stage: "signed" }).action).toBeNull();
  });

  it("scouts an unscouted recruit first", () => {
    expect(nextAction({ ...base, scouted: false }).action).toBe("scout");
  });

  it("offers a scholarship to a real, unoffered target in-season", () => {
    const r = nextAction({ ...base, hasScholarship: false, priority: 70 });
    expect(r.action).toBe("offer");
  });

  it("holds a comfortable leader instead of pouring more hours", () => {
    expect(nextAction({ ...base, winPct: 85 }).action).toBeNull();
  });

  it("hard-sells a contested high-priority target when the dealbreaker grades well", () => {
    expect(nextAction({ ...base, priority: 95, winPct: 25, dealbreakerStrong: true }).action).toBe("hardSell");
  });

  it("sends the house instead of hard-selling when the grade is weak", () => {
    expect(nextAction({ ...base, priority: 95, winPct: 25, dealbreakerStrong: false }).action).toBe("sendTheHouse");
  });

  it("uses a cheap influence action on a low-intensity target", () => {
    expect(["socialMedia", "dm"]).toContain(nextAction({ ...base, priority: 45, winPct: 55 }).action);
  });

  it("steps up past an action already active", () => {
    const r = nextAction({ ...base, priority: 95, winPct: 25, dealbreakerStrong: true, active: ["hardSell"] });
    expect(r.action).not.toBe("hardSell");
    expect(r.action).not.toBeNull();
  });

  it("never recommends a pitch before Top 5", () => {
    const r = nextAction({ ...base, stage: "top10", priority: 95, winPct: 25 });
    expect(["softSell", "hardSell", "sway"]).not.toContain(r.action);
  });

  it("pushes harder on a sliding race than a gaining one at the same odds", () => {
    const sliding = nextAction({ ...base, momentum: "down" });
    const gaining = nextAction({ ...base, momentum: "up" });
    expect(ACTIONS[sliding.action!].hours).toBeGreaterThan(ACTIONS[gaining.action!].hours);
  });

  it("respects the per-recruit cap room — never recommends an action that won't fit", () => {
    const r = nextAction({ ...base, priority: 95, winPct: 20, capRoom: 15 });
    expect(r.action).not.toBeNull();
    expect(ACTIONS[r.action!].hours).toBeLessThanOrEqual(15);
  });

  it("holds when the recruit is already at the weekly cap (no room)", () => {
    expect(nextAction({ ...base, capRoom: 0 }).action).toBeNull();
  });
});
