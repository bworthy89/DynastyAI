import { describe, it, expect } from "vitest";
import { transferPlan } from "../../src/analytics/gm-plan.js";
import type { RosterAnalysis } from "../../src/analytics/engine.js";
import type { Status } from "../../src/analytics/config.js";

function groupsOf(specs: { group: string; status: Status; graduating?: number }[]): RosterAnalysis {
  return {
    groups: specs.map((s) => ({
      group: s.group,
      status: s.status,
      graduating: s.graduating ?? 0,
      windows: { now: s.status, next: s.status, plusTwo: s.status },
    })),
  } as unknown as RosterAnalysis;
}

const total = (slots: { count: number }[]) => slots.reduce((n, s) => n + s.count, 0);

describe("transferPlan — attrition + weakest groups, never empty", () => {
  it("plans a floor of transfers even on a fully healthy roster", () => {
    const slots = transferPlan(groupsOf([
      { group: "QB", status: "Elite" },
      { group: "RB", status: "Good" },
      { group: "WR", status: "Good" },
      { group: "OL", status: "Adequate" },
    ]));
    expect(slots.length).toBeGreaterThan(0); // never "no transfers"
    expect(total(slots)).toBeGreaterThanOrEqual(2);
    expect(slots.every((s) => s.reason.length > 0)).toBe(true);
  });

  it("targets a critical group hardest, with a need reason", () => {
    const slots = transferPlan(groupsOf([
      { group: "OL", status: "Critical" },
      { group: "QB", status: "Elite" },
    ]));
    const ol = slots.find((s) => s.group.toLowerCase().includes("line") || s.group === "OL");
    expect(ol).toBeTruthy();
    expect(ol!.count).toBe(2); // critical → 2 adds
    expect(ol!.reason.toLowerCase()).toContain("critical");
  });

  it("targets a group losing starters (attrition) even when its status is fine", () => {
    const slots = transferPlan(groupsOf([
      { group: "CB", status: "Good", graduating: 2 },
      { group: "QB", status: "Elite" },
    ]));
    const attrition = slots.find((s) => /leav/i.test(s.reason));
    expect(attrition).toBeTruthy();
  });

  it("caps the class size", () => {
    const slots = transferPlan(groupsOf([
      { group: "QB", status: "Critical" },
      { group: "RB", status: "Critical" },
      { group: "WR", status: "Critical" },
      { group: "OL", status: "Critical" },
      { group: "CB", status: "Critical" },
    ]));
    expect(total(slots)).toBeLessThanOrEqual(5);
  });
});
