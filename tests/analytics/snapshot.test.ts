import { describe, it, expect } from "vitest";
import { recruitKey } from "../../src/analytics/snapshot.js";

describe("recruitKey", () => {
  it("disambiguates two same-name, same-position recruits by national rank", () => {
    expect(recruitKey("Chris Davis", "CB", 12)).not.toBe(recruitKey("Chris Davis", "CB", 48));
  });
  it("falls back to name+position when the rank is unknown (0)", () => {
    expect(recruitKey("Chris Davis", "CB")).toBe(recruitKey("Chris Davis", "CB", 0));
  });
});
