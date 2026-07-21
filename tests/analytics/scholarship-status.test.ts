import { describe, it, expect } from "vitest";
import { hasScholarship } from "../../src/analytics/gm-plan.js";

// ScholarshipStatus real members (schema 468): None / Revoked / New / Offered /
// Committed / Invalid. A prospect has an active scholarship only when one is
// New/Offered/Committed — the old `!== "None"` test wrongly counted Revoked (and
// the Invalid sentinel) as having an offer, bumping their hours cap.

describe("hasScholarship — an active scholarship offer, not just 'not None'", () => {
  it("counts New / Offered / Committed", () => {
    expect(hasScholarship("New")).toBe(true);
    expect(hasScholarship("Offered")).toBe(true);
    expect(hasScholarship("Committed")).toBe(true);
  });

  it("does not count None, a revoked offer, or the Invalid sentinel", () => {
    expect(hasScholarship("None")).toBe(false);
    expect(hasScholarship("Revoked")).toBe(false);
    expect(hasScholarship("Invalid")).toBe(false);
    expect(hasScholarship("")).toBe(false);
  });
});
