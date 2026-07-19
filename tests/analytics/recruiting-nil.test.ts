import { describe, it, expect } from "vitest";
import { assessTargetNil } from "../../src/analytics/recruiting.js";

describe("assessTargetNil — per-target NIL offer read", () => {
  it("reports no offer when nothing is set yet (preseason: all zero)", () => {
    const n = assessTargetNil(0, 0, 0);
    expect(n.status).toBe("none");
    expect(n.offerPct).toBe(0);
    expect(n.floorRaised).toBe(false);
  });

  it("flags an offer at expectation as neutral", () => {
    const n = assessTargetNil(100, 100, 100);
    expect(n.status).toBe("at");
    expect(n.offerPct).toBe(100);
    expect(n.floorRaised).toBe(false);
  });

  it("flags a below-expected offer as a weekly drag", () => {
    const n = assessTargetNil(100, 100, 80);
    expect(n.status).toBe("under");
    expect(n.offerPct).toBe(80);
  });

  it("flags an over-expected offer AND the permanent floor raise", () => {
    const n = assessTargetNil(100, 100, 150);
    expect(n.status).toBe("over");
    expect(n.offerPct).toBe(150);
    expect(n.floorRaised).toBe(true); // offer above the original ask sticks forever
  });

  it("still marks the floor as raised even when the current offer only matches an already-inflated expectation", () => {
    // Expectation already climbed to 150 from an earlier overpay; original ask was 100.
    const n = assessTargetNil(150, 100, 150);
    expect(n.status).toBe("at");
    expect(n.floorRaised).toBe(true);
  });

  it("caps offer percentage reporting and treats a pending offer (0) on a known expectation as 'none'", () => {
    const n = assessTargetNil(120, 120, 0);
    expect(n.status).toBe("none"); // expectation known, but no offer made yet
    expect(n.offerPct).toBe(0);
  });
});
