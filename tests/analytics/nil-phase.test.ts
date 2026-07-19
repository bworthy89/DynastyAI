import { describe, it, expect } from "vitest";
import { classifyNilPhase } from "../../src/analytics/gm-plan.js";
import type { RosterAnalysis } from "../../src/analytics/engine.js";
import type { Status } from "../../src/analytics/config.js";

// classifyNilPhase reads group statuses plus national context (team OVR + poll
// rank), so a deep roster at a G5 program isn't mislabeled a national contender.
function analysisOf(statuses: Status[]): RosterAnalysis {
  return { groups: statuses.map((status) => ({ status })) } as unknown as RosterAnalysis;
}

const RANKED = { ovr: 90, rank: 5 }; // nationally strong (ranked + elite OVR)
const G5 = { ovr: 72, rank: 34 }; // the Tulane case: decent roster, unranked, low OVR

describe("classifyNilPhase — program phase drives the NIL tilt", () => {
  it("a star-heavy roster at a nationally strong program is a contender → tilt Roster NIL", () => {
    const { phase, tilt } = classifyNilPhase(analysisOf(["Elite", "Elite", "Good", "Good", "Adequate"]), RANKED);
    expect(phase).toBe("contender");
    expect(tilt).toBe("roster");
  });

  it("the SAME strong roster at an unranked G5 program is ascending, not a contender", () => {
    const { phase, tilt } = classifyNilPhase(analysisOf(["Elite", "Elite", "Good", "Good", "Adequate"]), G5);
    expect(phase).toBe("ascending"); // Tulane: net +3 roster, but OVR 72 / unranked
    expect(tilt).toBe("split");
  });

  it("a high team OVR alone (even unranked) still counts as nationally strong", () => {
    const { phase } = classifyNilPhase(analysisOf(["Elite", "Good", "Good", "Adequate", "Adequate"]), { ovr: 86, rank: 0 });
    expect(phase).toBe("contender");
  });

  it("a hole-riddled roster is a rebuild → tilt Recruiting NIL, regardless of standing", () => {
    const { phase, tilt } = classifyNilPhase(analysisOf(["Critical", "Critical", "Thin", "Thin", "Adequate"]), RANKED);
    expect(phase).toBe("rebuild");
    expect(tilt).toBe("recruiting");
  });

  it("a balanced roster is ascending → split the budget", () => {
    const { phase, tilt } = classifyNilPhase(analysisOf(["Elite", "Good", "Thin", "Critical", "Adequate"]), RANKED);
    expect(phase).toBe("ascending");
    expect(tilt).toBe("split");
  });
});
