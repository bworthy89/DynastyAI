import { describe, it, expect } from "vitest";
import { devFactor } from "../../src/analytics/recruiting.js";

// TraitDevelopment real members: Normal / College_Impact / College_Star /
// College_Elite / Hidden (verified against schema 468). The engine's DEV_VALUE
// map stopped at College_Star, so College_Elite fell through to the Normal
// fallback — an elite-dev prospect was valued like an average one.

describe("devFactor — development-trait → recruiting priority factor", () => {
  it("ranks the dev tiers monotonically, with College_Elite at the top", () => {
    expect(devFactor("College_Elite")).toBeGreaterThan(devFactor("Normal"));
    expect(devFactor("College_Elite")).toBeGreaterThan(devFactor("College_Impact"));
    expect(devFactor("College_Elite")).toBeGreaterThanOrEqual(devFactor("College_Star"));
  });

  it("falls back to the Normal value for an unknown/hidden trait", () => {
    expect(devFactor("Hidden")).toBe(devFactor("Normal"));
    expect(devFactor("")).toBe(devFactor("Normal"));
  });
});
