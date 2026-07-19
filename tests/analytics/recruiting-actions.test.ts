import { describe, it, expect } from "vitest";
import { hoursPoolFor, hoursCap, reconcileActionCosts } from "../../src/analytics/recruiting-actions.js";
import { HOURS_POOL, ACTIONS } from "../../src/analytics/recruiting-actions-config.js";

describe("hoursPoolFor", () => {
  it("returns the live-verified Tulane value (2.5★ in-season = 400)", () => {
    expect(hoursPoolFor(2.5, "inSeason")).toBe(400);
  });

  it("returns the 5★ preseason and portal values", () => {
    expect(hoursPoolFor(5, "preseason")).toBe(1000);
    expect(hoursPoolFor(5, "portal")).toBe(1200);
  });

  it("snaps to the nearest half-star", () => {
    expect(hoursPoolFor(2.6, "inSeason")).toBe(400); // → 2.5★
    expect(hoursPoolFor(2.4, "inSeason")).toBe(400); // → 2.5★
  });

  it("clamps out-of-range prestige", () => {
    expect(hoursPoolFor(9, "inSeason")).toBe(800); // → 5★
    expect(hoursPoolFor(-1, "inSeason")).toBe(200); // → 0★
  });
});

describe("hoursCap", () => {
  it("is 50 by default", () => {
    expect(hoursCap()).toBe(50);
  });

  it("is 55 with a scholarship offered", () => {
    expect(hoursCap({ scholarship: true })).toBe(55);
  });

  it("is 70 with Always Be Crootin' (supersedes the scholarship bump)", () => {
    expect(hoursCap({ scholarship: true, alwaysBeCrootin: true })).toBe(70);
  });
});

describe("action economy config consistency", () => {
  it("has all 11 half-star pool rows with a preseason bonus over in-season", () => {
    expect(HOURS_POOL).toHaveLength(11);
    for (const r of HOURS_POOL) {
      expect(r.preseason).toBeGreaterThan(0);
      expect(r.inSeason).toBeGreaterThan(0);
      expect(r.portal).toBeGreaterThan(0);
      expect(r.preseason).toBeGreaterThan(r.inSeason);
    }
  });

  it("gives every action positive hours, a bucket, and a gate", () => {
    for (const [name, spec] of Object.entries(ACTIONS)) {
      expect(spec.hours, name).toBeGreaterThan(0);
      expect(["returned", "sticky"]).toContain(spec.bucket);
      expect(["any", "top5"]).toContain(spec.gate);
    }
  });

  it("does not resurrect the fake Contact HS Coaches action", () => {
    expect(Object.keys(ACTIONS)).not.toContain("hsCoaches");
  });
});

describe("reconcileActionCosts (self-verify from real feedback entries)", () => {
  it("confirms an assumed cost the game agrees with (F&F = 25h)", () => {
    const r = reconcileActionCosts([{ type: "ContactFriendsAndFamily", hours: 25 }]);
    const ff = r.find((x) => x.action === "friendsFamily")!;
    expect(ff).toMatchObject({ assumed: 25, observed: 25, agrees: true, samples: 1 });
  });

  it("flags drift where the game disagrees (visit logs 50h vs assumed 10)", () => {
    const r = reconcileActionCosts([{ type: "VisitRecruitsSchool", hours: 50 }]);
    const v = r.find((x) => x.action === "visit")!;
    expect(v.observed).toBe(50);
    expect(v.assumed).toBe(10);
    expect(v.agrees).toBe(false);
  });

  it("ignores 0-hour entries (offer/schedule-visit log 0, billed separately)", () => {
    const r = reconcileActionCosts([{ type: "OFFERSCHOLARSHIP", hours: 0 }, { type: "SCHEDULEVISIT", hours: 0 }]);
    expect(r).toHaveLength(0);
  });

  it("takes the most common observed cost across samples", () => {
    const r = reconcileActionCosts([
      { type: "VisitRecruitsSchool", hours: 50 },
      { type: "VisitRecruitsSchool", hours: 50 },
      { type: "VisitRecruitsSchool", hours: 10 },
    ]);
    const v = r.find((x) => x.action === "visit")!;
    expect(v.observed).toBe(50);
    expect(v.samples).toBe(3);
  });

  it("ignores action types it doesn't recognize", () => {
    expect(reconcileActionCosts([{ type: "SomethingNew", hours: 12 }])).toHaveLength(0);
  });
});
