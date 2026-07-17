import { describe, it, expect } from "vitest";
import { starterQuality, depthAdequacy, backupQuality, futureOutlook } from "../../src/analytics/subscores.js";
import type { Player } from "../../src/domain/types.js";

const mk = (overall: number, schoolYear: Player["schoolYear"] = "Junior", dev: Player["dev"] = "Normal"): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "WR", overall, schoolYear, redshirt: "Eligible", dev });

describe("subscores", () => {
  it("starterQuality averages quality of the top `starters` by OVR", () => {
    // top 3 = 90,80,70 -> quality 100,75,50 -> avg 75
    const s = starterQuality([mk(60), mk(90), mk(70), mk(80)], 3);
    expect(Math.round(s)).toBe(75);
  });
  it("depthAdequacy is count/target*100, but heavily penalized below starter count", () => {
    expect(depthAdequacy(9, { starters: 5, target: 9 })).toBe(100);
    expect(depthAdequacy(3, { starters: 5, target: 9 })).toBeLessThan(40); // below starters
  });
  it("backupQuality scores the tier behind the starters", () => {
    // starters=1 -> backups are ranks 2..target; here just the 70 -> quality 50
    expect(Math.round(backupQuality([mk(90), mk(70)], 1, 3))).toBe(50);
    expect(backupQuality([mk(90)], 1, 3)).toBe(0); // no backups at all
  });
  it("futureOutlook penalizes senior-heavy groups and rewards young dev talent", () => {
    const allSeniors = [mk(80, "Senior"), mk(80, "Senior")];
    const youngStuds = [mk(80, "Freshman", "College_Star"), mk(80, "Sophomore", "College_Impact")];
    expect(futureOutlook(youngStuds)).toBeGreaterThan(futureOutlook(allSeniors));
  });
});
